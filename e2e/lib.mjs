import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
export const BASE = 'http://localhost:3000';
export const SHOTS = new URL('./shots', import.meta.url).pathname;

export async function latestCode(email, after) {
  for (let i = 0; i < 30; i++) {
    const r = await fetch(`http://127.0.0.1:54324/api/v1/search?query=to:${encodeURIComponent(email)}`).then((r) => r.json());
    const m = r.messages?.find((m) => new Date(m.Created).getTime() >= after - 2000);
    if (m) {
      const full = await fetch(`http://127.0.0.1:54324/api/v1/message/${m.ID}`).then((r) => r.json());
      const code = full.HTML.match(/>(\d{6})</)?.[1];
      const link = full.HTML.match(/href="([^"]+auth\/confirm[^"]+)"/)?.[1]?.replace(/&amp;/g, '&');
      return { code, link, subject: full.Subject };
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('no email for ' + email);
}

export async function login(email, { viaLink = false } = {}) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
  await page.goto(BASE + '/');
  const t0 = Date.now();
  await page.fill('input[name=email]', email);
  await page.click('button[type=submit]');
  await page.waitForSelector('input[name=code]');
  const { code, link } = await latestCode(email, t0);
  if (viaLink) await page.goto(link);
  else {
    await page.fill('input[name=code]', code);
    await page.click('button[type=submit]');
  }
  await page.waitForURL(BASE + '/');
  return { browser, ctx, page, errors };
}

export async function check(page, errors, name) {
  const bad = await page.locator('text=That didn’t work, text=That didn\'t work').count().catch(() => 0);
  const body = await page.locator('body').innerText();
  if (/That didn.t work|Application error|Unhandled Runtime Error/.test(body)) errors.push(`${name}: error boundary: ${body.slice(0, 300)}`);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true, caret: 'initial' });
  return bad;
}
