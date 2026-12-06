import 'server-only';
import type { Supa } from '@/lib/supabase/server';
import { effectiveNtrp, type EffectiveRating, type RatingSnapshot } from '@/lib/domain/ratings';
import type { Database } from '@/lib/database.types';

export type Tables<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row'];
export type Person = Tables<'people'>;
export type Team = Tables<'teams'>;
export type Match = Tables<'matches'>;

/** Throws on error; for list / single queries. */
export function unwrap<T>(res: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (res.error) throw new Error(res.error.message);
  return res.data as NonNullable<T>;
}

/** Throws on error; for maybeSingle() queries where "not found" is null. */
export function unwrapMaybe<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

/** All rating snapshots for a set of people, grouped. */
export async function ratingsFor(supabase: Supa, personIds: string[]) {
  const map = new Map<string, RatingSnapshot[]>();
  if (!personIds.length) return map;
  const rows = unwrap(
    await supabase
      .from('rating_snapshots')
      .select('person_id, source, value, as_of, created_at')
      .in('person_id', [...new Set(personIds)]),
  );
  for (const r of rows) {
    const list = map.get(r.person_id) ?? [];
    list.push({ source: r.source, value: Number(r.value), as_of: r.as_of, created_at: r.created_at });
    map.set(r.person_id, list);
  }
  return map;
}

export async function ntrpFor(supabase: Supa, personIds: string[]) {
  const ratings = await ratingsFor(supabase, personIds);
  const out = new Map<string, EffectiveRating | null>();
  for (const id of personIds) out.set(id, effectiveNtrp(ratings.get(id) ?? []));
  return out;
}

export async function getTeamWithRoster(supabase: Supa, teamId: string) {
  const team = unwrapMaybe(await supabase.from('teams').select('*').eq('id', teamId).maybeSingle());
  if (!team) return null;
  const members = unwrap(
    await supabase
      .from('team_members')
      .select('role, person:people(id, full_name, gender, handedness, preferred_side, user_id)')
      .eq('team_id', teamId),
  );
  const ids = members.map((m) => m.person!.id);
  const ntrp = await ntrpFor(supabase, ids);
  const roleOrder = { captain: 0, co_captain: 1, player: 2 } as const;
  const roster = members
    .map((m) => ({ ...m.person!, role: m.role, ntrp: ntrp.get(m.person!.id) ?? null }))
    .sort((a, b) => roleOrder[a.role] - roleOrder[b.role] || a.full_name.localeCompare(b.full_name));
  return { team, roster };
}

export type MatchBundle = NonNullable<Awaited<ReturnType<typeof getMatchBundle>>>;

export async function getMatchBundle(supabase: Supa, matchId: string) {
  const match = unwrap(
    await supabase
      .from('matches')
      .select('*, team:teams!matches_team_id_fkey(*), opponent:teams!matches_opponent_team_id_fkey(*)')
      .eq('id', matchId)
      .maybeSingle(),
  );
  if (!match) return null;
  const [linesRes, availRes] = await Promise.all([
    supabase
      .from('match_lines')
      .select('*, players:match_line_players(side, slot, person_id), sets:match_line_sets(*)')
      .eq('match_id', matchId),
    supabase.from('availability').select('*').eq('match_id', matchId),
  ]);
  const lines = unwrap(linesRes).sort(
    (a, b) => (a.kind === b.kind ? a.line_number - b.line_number : a.kind === 'singles' ? -1 : 1),
  );
  lines.forEach((l) => l.sets.sort((a, b) => a.set_number - b.set_number));
  const availability = unwrap(availRes);

  const personIds = new Set<string>();
  lines.forEach((l) => l.players.forEach((p) => personIds.add(p.person_id)));
  const people = personIds.size
    ? unwrap(await supabase.from('people').select('id, full_name, gender').in('id', [...personIds]))
    : [];
  const names = new Map(people.map((p) => [p.id, p]));
  return { match, team: match.team!, opponent: match.opponent, lines, availability, names };
}

/** W-L together for any set of pairs, from the pair_records view. Keys are "a|b" with a<b. */
export async function pairRecords(supabase: Supa, personIds: string[]) {
  const out = new Map<string, { wins: number; losses: number; played: number }>();
  if (personIds.length < 2) return out;
  const rows = unwrap(
    await supabase.from('pair_records').select('*').in('person_a', personIds).in('person_b', personIds),
  );
  for (const r of rows) out.set(`${r.person_a}|${r.person_b}`, { wins: r.wins ?? 0, losses: r.losses ?? 0, played: r.played ?? 0 });
  return out;
}

export async function pairNoteCounts(supabase: Supa, personIds: string[]) {
  const out = new Map<string, number>();
  if (personIds.length < 2) return out;
  const rows = unwrap(
    await supabase.from('notes').select('person_id, person2_id').eq('subject', 'pairing').in('person_id', personIds).in('person2_id', personIds),
  );
  for (const r of rows) {
    const k = `${r.person_id}|${r.person2_id}`;
    out.set(k, (out.get(k) ?? 0) + 1);
  }
  return out;
}

export function pairKey(a: string, b: string) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** Author display names for notes / history. */
export async function authorNames(supabase: Supa, userIds: (string | null)[]) {
  const ids = [...new Set(userIds.filter((x): x is string => !!x))];
  const out = new Map<string, string>();
  if (!ids.length) return out;
  const rows = unwrap(await supabase.from('people').select('user_id, full_name').in('user_id', ids));
  for (const r of rows) if (r.user_id) out.set(r.user_id, r.full_name);
  return out;
}
