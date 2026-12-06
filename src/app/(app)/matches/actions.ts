'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { actionContext } from '@/lib/auth';
import type { SetScore } from '@/lib/domain/score';
import { zonedToUtc } from '@/lib/domain/time';

export async function saveLineup(matchId: string, assignments: { lineId: string; playerIds: (string | null)[] }[]) {
  const { supabase } = await actionContext();
  const lineIds = assignments.map((a) => a.lineId);
  // Guard: every line must belong to this match.
  const { data: lines, error: le } = await supabase.from('match_lines').select('id').eq('match_id', matchId).in('id', lineIds);
  if (le) throw new Error(le.message);
  if ((lines ?? []).length !== lineIds.length) throw new Error('Lines do not belong to this match');
  const used = new Set<string>();
  for (const a of assignments) for (const p of a.playerIds) {
    if (!p) continue;
    if (used.has(p)) throw new Error('A player can only play one line');
    used.add(p);
  }
  const { error: de } = await supabase.from('match_line_players').delete().in('line_id', lineIds).eq('side', 'us');
  if (de) throw new Error(de.message);
  const rows = assignments.flatMap((a) =>
    a.playerIds.map((p, i) => (p ? { line_id: a.lineId, side: 'us' as const, slot: i + 1, person_id: p } : null)).filter((x) => x !== null),
  );
  if (rows.length) {
    const { error } = await supabase.from('match_line_players').insert(rows);
    if (error) throw new Error(error.message);
  }
  revalidatePath(`/matches/${matchId}`);
  return { ok: true };
}

export async function saveLineScore(input: {
  matchId: string;
  lineId: string;
  sets: SetScore[];
  winner: 'us' | 'them' | null;
  outcome: 'played' | 'retired' | 'default' | 'timed';
  them: (string | null)[] | null;
}) {
  const { supabase } = await actionContext();
  const { error } = await supabase.rpc('save_line_score', {
    p_line_id: input.lineId,
    p_sets: input.sets.map((s) => ({ us: s.us, them: s.them, us_tb: s.us_tb ?? null, them_tb: s.them_tb ?? null, mtb: !!s.mtb })),
    p_winner: input.winner as 'us' | 'them',
    p_outcome: input.outcome,
    p_them: input.them ? (input.them.filter(Boolean) as string[]) : undefined,
  });
  if (error) return { error: error.message };
  revalidatePath(`/matches/${input.matchId}`);
  return { ok: true };
}

/** Courtside: add an opponent we've never seen, straight onto their roster. */
export async function quickAddOpponent(input: { name: string; gender: 'M' | 'F' | 'X'; teamId: string | null }) {
  const { supabase } = await actionContext();
  const { data, error } = await supabase.from('people').insert({ full_name: input.name.trim(), gender: input.gender }).select('id, full_name, gender').single();
  if (error) throw new Error(error.message);
  if (input.teamId) await supabase.from('team_members').insert({ team_id: input.teamId, person_id: data.id, role: 'player' });
  return data;
}

export async function updateMatch(form: FormData) {
  const { supabase } = await actionContext();
  const id = String(form.get('id'));
  const ha = String(form.get('home_away') ?? '');
  const { error } = await supabase
    .from('matches')
    .update({
      starts_at: zonedToUtc(String(form.get('date')), String(form.get('time') || '00:00')).toISOString(),
      site: String(form.get('site') ?? '').trim() || null,
      is_home: ha === 'home' ? true : ha === 'away' ? false : null,
      status: String(form.get('status')) as 'scheduled' | 'completed' | 'cancelled' | 'postponed',
    })
    .eq('id', id);
  if (error) throw new Error(error.message);
  revalidatePath(`/matches/${id}`);
}

export async function deleteMatch(form: FormData) {
  const { supabase } = await actionContext();
  const id = String(form.get('id'));
  const teamId = String(form.get('team_id'));
  const { error } = await supabase.from('matches').delete().eq('id', id);
  if (error) throw new Error(error.message);
  redirect(`/teams/${teamId}`);
}
