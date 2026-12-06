import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export interface Viewer {
  userId: string;
  email: string | null;
  isAdmin: boolean;
  personId: string | null;
  personName: string | null;
  /** team ids where the viewer is captain or co-captain */
  captainOf: string[];
  teamIds: string[];
}

/** Current member, or redirect. Cached per request. */
export const getViewer = cache(async (): Promise<Viewer> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect('/login');
  const [{ data: au }, { data: person }] = await Promise.all([
    supabase.from('app_users').select('is_admin, active').eq('user_id', data.user.id).maybeSingle(),
    supabase.from('people').select('id, full_name').eq('user_id', data.user.id).maybeSingle(),
  ]);
  if (!au || !au.active) redirect('/auth/not-invited');
  let captainOf: string[] = [];
  let teamIds: string[] = [];
  if (person) {
    const { data: tm } = await supabase.from('team_members').select('team_id, role').eq('person_id', person.id);
    teamIds = (tm ?? []).map((t) => t.team_id);
    captainOf = (tm ?? []).filter((t) => t.role !== 'player').map((t) => t.team_id);
  }
  return {
    userId: data.user.id,
    email: data.user.email ?? null,
    isAdmin: au.is_admin,
    personId: person?.id ?? null,
    personName: person?.full_name ?? null,
    captainOf,
    teamIds,
  };
});

export function canManageTeam(v: Viewer, team: { id: string; is_ours: boolean }) {
  return v.isAdmin || !team.is_ours || v.captainOf.includes(team.id);
}

/** For server actions: returns the client and viewer, throwing (not redirecting) if not a member. */
export async function actionContext() {
  const supabase = await createClient();
  const viewer = await getViewer();
  return { supabase, viewer };
}
