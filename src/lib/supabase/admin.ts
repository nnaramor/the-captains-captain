import 'server-only';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/database.types';
import { env } from '@/lib/env';

/** Service-role client. Used only for invites and post-login bookkeeping. Never import from client code. */
export function createAdminClient() {
  if (!env.supabaseSecret) throw new Error('SUPABASE_SECRET_KEY is not set');
  return createClient<Database>(env.supabaseUrl, env.supabaseSecret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
