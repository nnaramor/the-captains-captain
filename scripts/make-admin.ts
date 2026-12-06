/**
 * Bootstrap the first admin on a fresh project:
 *   npm run make-admin -- you@example.com "Your Name" M
 * Creates (or finds) the auth user, marks them admin, links/creates their person record.
 * They then sign in at /login with that email.
 */
import { config } from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../src/lib/database.types';

config({ path: '.env.local' });
const [email, name, gender = 'X'] = process.argv.slice(2);
if (!email || !name) {
  console.error('usage: npm run make-admin -- email "Full Name" [M|F]');
  process.exit(1);
}
const db = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

async function main() {
  const list = await db.auth.admin.listUsers({ perPage: 1000 });
  if (list.error) throw list.error;
  let userId = list.data.users.find((u) => u.email === email.toLowerCase())?.id;
  if (!userId) {
    const c = await db.auth.admin.createUser({ email: email.toLowerCase(), email_confirm: true });
    if (c.error || !c.data.user) throw c.error;
    userId = c.data.user.id;
  }
  const up = await db.from('app_users').upsert({ user_id: userId, is_admin: true, active: true });
  if (up.error) throw up.error;
  const existing = await db.from('people').select('id').eq('user_id', userId).maybeSingle();
  if (!existing.data) {
    const p = await db.from('people').insert({ full_name: name, gender: gender as 'M' | 'F' | 'X', user_id: userId }).select('id').single();
    if (p.error) throw p.error;
  }
  console.log(`${email} is an admin. Sign in at /login.`);
}
main().catch((e) => { console.error(e); process.exit(1); });
