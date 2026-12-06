'use server';
import { revalidatePath } from 'next/cache';
import { getViewer } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { env } from '@/lib/env';

export type InviteState = { error?: string; ok?: string };

async function requireAdmin() {
  const v = await getViewer();
  if (!v.isAdmin) throw new Error('Admins only');
  return v;
}

export async function invite(_: InviteState, form: FormData): Promise<InviteState> {
  const viewer = await requireAdmin();
  const admin = createAdminClient();
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const personId = String(form.get('person_id') ?? '');
  const newName = String(form.get('full_name') ?? '').trim();
  const gender = (String(form.get('gender') ?? 'X') || 'X') as 'M' | 'F' | 'X';
  if (!email.includes('@')) return { error: 'Enter an email' };
  if (!personId && !newName) return { error: 'Pick their player profile or enter a name' };

  if (personId) {
    const { data: p } = await admin.from('people').select('user_id, full_name').eq('id', personId).single();
    if (p?.user_id) return { error: `${p.full_name} is already linked to a login` };
  }

  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo: `${env.siteUrl}/auth/confirm` });
  if (error || !data.user) {
    return { error: /already been registered|already exists/i.test(error?.message ?? '') ? 'That email already has an account.' : error?.message ?? 'Invite failed' };
  }
  const userId = data.user.id;
  await admin.from('app_users').upsert({ user_id: userId, is_admin: form.get('is_admin') === 'on', active: true });
  let pid = personId;
  if (pid) {
    await admin.from('people').update({ user_id: userId }).eq('id', pid);
  } else {
    const { data: p, error: pe } = await admin.from('people').insert({ full_name: newName, gender, user_id: userId, created_by: viewer.userId }).select('id').single();
    if (pe) return { error: pe.message };
    pid = p.id;
    await admin.from('person_contacts').insert({ person_id: pid, kind: 'email', value: email });
  }
  const teamId = String(form.get('team_id') ?? '');
  if (teamId) await admin.from('team_members').upsert({ team_id: teamId, person_id: pid, role: 'player' }, { onConflict: 'team_id,person_id', ignoreDuplicates: true });
  await admin.from('invites').insert({ email, person_id: pid, invited_by: viewer.userId, user_id: userId });
  revalidatePath('/admin');
  return { ok: `Invite sent to ${email}.` };
}

export async function setMemberFlags(form: FormData) {
  await requireAdmin();
  const admin = createAdminClient();
  const userId = String(form.get('user_id'));
  const patch: { is_admin?: boolean; active?: boolean } = {};
  if (form.has('is_admin')) patch.is_admin = form.get('is_admin') === 'true';
  if (form.has('active')) patch.active = form.get('active') === 'true';
  await admin.from('app_users').update(patch).eq('user_id', userId);
  revalidatePath('/admin');
}

/** Link an existing login to a different person record (e.g. after a duplicate was created). */
export async function linkPerson(form: FormData) {
  await requireAdmin();
  const admin = createAdminClient();
  const userId = String(form.get('user_id'));
  const personId = String(form.get('person_id'));
  if (!personId) return;
  await admin.from('people').update({ user_id: null }).eq('user_id', userId);
  await admin.from('people').update({ user_id: userId }).eq('id', personId);
  revalidatePath('/admin');
}
