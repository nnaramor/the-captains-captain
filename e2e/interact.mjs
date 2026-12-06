// Requires: local Supabase running, a freshly seeded DB (npm run seed -- --reset), and `npm run dev` on :3000.
import { login, check, BASE, latestCode } from './lib.mjs';
const log = (...a) => console.log('✓', ...a);
const { browser, page, errors } = await login('captain@example.com', { viaLink: true });
log('magic link login');
const go = async (loc) => { const b = page.url(); await loc.click(); await page.waitForURL((u) => u.toString() !== b); await page.waitForLoadState('networkidle'); };

// 1. Availability on home
await page.locator('button:has-text("I\'m in")').first().click();
await page.waitForTimeout(800); await page.reload();
log('availability set; remaining prompts:', await page.locator('button:has-text("I\'m in")').count());

// 2. Lineup builder: men's team, Dec 6 match (0/5 lines). Tap-to-place.
await page.goto(BASE + '/teams'); await go(page.locator('text=Deuce Bigalows 3.5').first());
const teamPath = new URL(page.url()).pathname;
await go(page.locator('a[href^="/matches/"]').nth(4));
const matchPath = new URL(page.url()).pathname;
await page.goto(BASE + matchPath + '/lineup'); await page.waitForLoadState('networkidle');
const pool = () => page.locator('div.flex.flex-wrap.gap-2 > div[role=button], div.flex.flex-wrap.gap-2 div[role=button]');
const slots = page.locator('[class*="border-dashed"][class*="min-h-14"]');
for (let i = 0; i < 8; i++) {
  await pool().first().click();
  await slots.nth(i).click();
  await page.waitForTimeout(100);
}
// Try an illegal move: put Robin? Add a 4.0? Men's roster only ≤3.5 + Robin(manual).
const status = await page.locator('text=/Lineup is legal|rule violation/').first().innerText();
log('lineup status after placing 8:', status);
await page.locator('button:has-text("Save")').last().click();
await page.waitForSelector('button:has-text("Saved")');
await check(page, errors, 'i1-lineup-saved');
log('lineup saved');

// 3. Score entry for S1 on that match
await page.goto(BASE + matchPath); await page.waitForLoadState('networkidle');
await page.locator('button:has-text("Score")').first().click();
const nums = page.locator('input[aria-label^="Set"]');
await page.fill('input[aria-label="Set 1 us"]', '6'); await page.fill('input[aria-label="Set 1 them"]', '3');
await page.fill('input[aria-label="Set 2 us"]', '7'); await page.fill('input[aria-label="Set 2 them"]', '6');
await page.fill('input[aria-label="Set 2 tiebreak loser points"]', '4');
await page.locator('div.flex.flex-wrap.gap-1\\.5 button').first().click(); // opponent chip
await page.locator('button:has-text("Save score")').click();
await page.waitForSelector('text=6-3, 7-6(4)');
log('score saved: 6-3, 7-6(4)');
// edit it
await page.locator('button:has-text("Edit")').first().click();
await page.fill('input[aria-label="Set 1 them"]', '4');
await page.locator('button:has-text("Save score")').click();
await page.waitForSelector('text=6-4, 7-6(4)');
await page.goto(BASE + matchPath + '/history'); await page.waitForLoadState('networkidle');
await check(page, errors, 'i2-history');
log('history entries:', await page.locator('.line-through').count());

// 4. CSV import
await page.goto(BASE + teamPath + '/import'); await page.waitForLoadState('networkidle');
await page.fill('textarea[name=csv]', 'date,time,opponent,site\n3/7/2027,6:30 PM,@ Smash Brothers,Their club\n3/14/2027,10am,Baseline Bandits,Home\n3/14/2027,10am,Baseline Bandits,Home\nbad,,x,');
await page.locator('button:has-text("Import")').click();
await page.waitForSelector('text=/Imported \\d+ match/');
log('csv:', (await page.locator('main').innerText()).split('\n').slice(2, 6).join(' | '));

// 5. Practice session: 9 players, 2 courts, 3 rounds; late arrival; early leaver
await page.goto(BASE + '/play'); await page.waitForLoadState('networkidle');
await page.fill('input[name=title]', 'E2E drills');
await page.selectOption('select[name=rounds]', { label: '3' }).catch(() => {});
await page.fill('input[name=rounds]', '3');
await go(page.locator('button:has-text("Start session")'));
const sessionPath = new URL(page.url()).pathname;
const picker = page.locator('input[placeholder*="search"]');
for (const n of ['Marcus', 'Dev', 'Tom', 'Chris', 'Ray', 'Ben', 'Priya', 'Grace', 'Tanya']) {
  await picker.fill(n);
  await page.locator('ul.absolute button').first().click();
  await page.waitForTimeout(700);
}
await page.locator('button:has-text("Generate rounds")').click();
await page.waitForSelector('text=Round 3');
log('rounds generated; byes R1:', await page.locator('text=Sitting out').first().innerText());
// Score round 1 court 1
const scoreInputs = page.locator('input[aria-label^="Team"]');
await scoreInputs.nth(0).fill('6'); await scoreInputs.nth(1).fill('4');
await page.locator('button:has-text("Save score")').first().click();
await page.waitForSelector('text=on court');
// late arrival
await picker.fill('Meg'); await page.locator('ul.absolute button').first().click(); await page.waitForTimeout(1500);
// early leaver
await page.locator('button:has-text("Leaving")').first().click(); await page.waitForTimeout(1500);
await page.reload();
const body = await page.locator('main').innerText();
log('late arrival shown:', /from R2/.test(body), '| leaver shown:', /left after R1/.test(body));
await check(page, errors, 'i3-session');

// 6. Invite
await page.goto(BASE + '/admin'); await page.waitForLoadState('networkidle');
await page.fill('input[name=email]', 'newfriend@example.com');
await page.locator('button:has-text("New person")').click();
await page.fill('input[name=full_name]', 'New Friend');
const t0 = Date.now();
await page.locator('button:has-text("Send invite")').click();
await page.waitForSelector('text=Invite sent');
const inv = await latestCode('newfriend@example.com', t0);
log('invite email:', inv.subject, '| link ok:', !!inv.link);
await check(page, errors, 'i4-admin');
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'NO ERRORS');
await browser.close();

// 7. Invited user accepts via link; non-captain permissions
{
  const { chromium, devices } = (await import('node:module')).createRequire(import.meta.url)('playwright');
  const b = await chromium.launch(); const p = await (await b.newContext(devices['iPhone 13'])).newPage();
  await p.goto(inv.link); await p.waitForURL(BASE + '/');
  log('invitee landed on home:', (await p.locator('h1').innerText()));
  await b.close();
}
{
  const s = await login('player@example.com');
  await s.page.goto(BASE + matchPath + '/lineup'); await s.page.waitForLoadState('networkidle');
  log('player redirected from lineup builder:', !s.page.url().endsWith('/lineup'));
  const canScore = await s.page.locator('button:has-text("Edit"), button:has-text("Score")').count();
  log('player sees score buttons:', canScore);
  await s.page.goto(BASE + '/admin'); log('player blocked from admin:', !s.page.url().endsWith('/admin'));
  await s.browser.close();
}
// 8. Uninvited email
{
  const { chromium } = (await import('node:module')).createRequire(import.meta.url)('playwright');
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto(BASE + '/login'); await p.fill('input[name=email]', 'stranger@example.com'); await p.click('button[type=submit]');
  await p.waitForSelector('text=/invite list|not allowed/i');
  log('stranger refused:', await p.locator('p.text-red-700').innerText());
  await b.close();
}
