import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

export async function markInviteAccepted(userId: string) {
  try {
    const admin = createAdminClient();
    await admin.from('invites').update({ accepted_at: new Date().toISOString() }).eq('user_id', userId).is('accepted_at', null);
  } catch {
    // Bookkeeping only; never block sign-in on it.
  }
}
