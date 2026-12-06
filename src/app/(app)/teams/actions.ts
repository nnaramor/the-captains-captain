'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { actionContext } from '@/lib/auth';
import { defaultRulesFor, type GenderRule, type LeagueType } from '@/lib/domain/rules';
import { parseScheduleCsv } from '@/lib/domain/csv';
import { zonedToUtc } from '@/lib/domain/time';
import type { Supa } from '@/lib/supabase/server';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const num = (f: FormData, k: string) => (str(f, k) === '' ? null : Number(str(f, k)));

export async function createTeam(form: FormData) {
  const { supabase, viewer } = await actionContext();
  const league_type = str(form, 'league_type') as LeagueType;
  const level = Number(str(form, 'level'));
  if (!Number.isFinite(level)) throw new Error('Level is required');
  const rules = defaultRulesFor(league_type, level, (str(form, 'gender_rule') || 'open') as GenderRule);
  const is_ours = form.get('is_ours') === 'on';
  const { data: team, error } = await supabase
    .from('teams')
    .insert({
      name: str(form, 'name'),
      is_ours,
      age_division: str(form, 'age_division') || '18+',
      season: str(form, 'season') || null,
      section: str(form, 'section') || null,
      district: str(form, 'district') || null,
      area: str(form, 'area') || null,
      ...rules,
    })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  // The creator captains their own new team.
  if (is_ours && viewer.personId && form.get('i_captain') === 'on') {
    const { error: e } = await supabase.from('team_members').insert({ team_id: team.id, person_id: viewer.personId, role: 'captain' });
    if (e) throw new Error(e.message);
  }
  redirect(`/teams/${team.id}`);
}

export async function updateTeam(form: FormData) {
  const { supabase } = await actionContext();
  const id = str(form, 'id');
  const { error } = await supabase
    .from('teams')
    .update({
      name: str(form, 'name'),
      league_type: str(form, 'league_type') as LeagueType,
      age_division: str(form, 'age_division'),
      level: Number(str(form, 'level')),
      season: str(form, 'season') || null,
      section: str(form, 'section') || null,
      district: str(form, 'district') || null,
      area: str(form, 'area') || null,
      gender_rule: str(form, 'gender_rule') as GenderRule,
      singles_lines: Number(str(form, 'singles_lines')),
      doubles_lines: Number(str(form, 'doubles_lines')),
      combined_limit: num(form, 'combined_limit'),
      individual_max: num(form, 'individual_max'),
      partner_gap_max: num(form, 'partner_gap_max'),
    })
    .eq('id', id);
  if (error) throw new Error(error.message);
  redirect(`/teams/${id}`);
}

export async function addMember(form: FormData) {
  const { supabase } = await actionContext();
  const team_id = str(form, 'team_id');
  const person_id = str(form, 'person_id');
  if (!person_id) return;
  const { error } = await supabase
    .from('team_members')
    .upsert({ team_id, person_id, role: (str(form, 'role') || 'player') as 'player' }, { onConflict: 'team_id,person_id', ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  revalidatePath(`/teams/${team_id}`);
}

export async function setMemberRole(form: FormData) {
  const { supabase } = await actionContext();
  const team_id = str(form, 'team_id');
  const { error } = await supabase
    .from('team_members')
    .update({ role: str(form, 'role') as 'player' | 'captain' | 'co_captain' })
    .eq('team_id', team_id)
    .eq('person_id', str(form, 'person_id'));
  if (error) throw new Error(error.message);
  revalidatePath(`/teams/${team_id}`);
}

export async function removeMember(form: FormData) {
  const { supabase } = await actionContext();
  const team_id = str(form, 'team_id');
  const { error } = await supabase.from('team_members').delete().eq('team_id', team_id).eq('person_id', str(form, 'person_id'));
  if (error) throw new Error(error.message);
  revalidatePath(`/teams/${team_id}`);
}

async function findOrCreateOpponent(supabase: Supa, ours: { level: number; league_type: LeagueType; age_division: string; season: string | null; gender_rule: GenderRule; singles_lines: number; doubles_lines: number; combined_limit: number | null; individual_max: number | null; partner_gap_max: number | null }, name: string) {
  const { data: existing } = await supabase.from('teams').select('id').eq('is_ours', false).ilike('name', name).limit(1);
  if (existing?.length) return existing[0].id;
  const { data, error } = await supabase
    .from('teams')
    .insert({ ...ours, name, is_ours: false })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}

export async function createLines(supabase: Supa, matchId: string, singles: number, doubles: number) {
  const rows = [
    ...Array.from({ length: singles }, (_, i) => ({ match_id: matchId, kind: 'singles' as const, line_number: i + 1 })),
    ...Array.from({ length: doubles }, (_, i) => ({ match_id: matchId, kind: 'doubles' as const, line_number: i + 1 })),
  ];
  if (rows.length) {
    const { error } = await supabase.from('match_lines').insert(rows);
    if (error) throw new Error(error.message);
  }
}

async function ourTeam(supabase: Supa, id: string) {
  const { data, error } = await supabase.from('teams').select('*').eq('id', id).single();
  if (error) throw new Error(error.message);
  return data;
}

function rulesOf(t: Awaited<ReturnType<typeof ourTeam>>) {
  return {
    level: Number(t.level), league_type: t.league_type, age_division: t.age_division, season: t.season, gender_rule: t.gender_rule,
    singles_lines: t.singles_lines, doubles_lines: t.doubles_lines,
    combined_limit: t.combined_limit === null ? null : Number(t.combined_limit),
    individual_max: t.individual_max === null ? null : Number(t.individual_max),
    partner_gap_max: t.partner_gap_max === null ? null : Number(t.partner_gap_max),
  };
}

export async function createMatch(form: FormData) {
  const { supabase } = await actionContext();
  const team_id = str(form, 'team_id');
  const team = await ourTeam(supabase, team_id);
  let opponent_team_id = str(form, 'opponent_team_id') || null;
  const newOpp = str(form, 'opponent_name');
  if (!opponent_team_id && newOpp) opponent_team_id = await findOrCreateOpponent(supabase, rulesOf(team), newOpp);
  const ha = str(form, 'home_away');
  const { data: match, error } = await supabase
    .from('matches')
    .insert({
      team_id,
      opponent_team_id,
      starts_at: zonedToUtc(str(form, 'date'), str(form, 'time') || '00:00').toISOString(),
      site: str(form, 'site') || null,
      is_home: ha === 'home' ? true : ha === 'away' ? false : null,
    })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  await createLines(supabase, match.id, team.singles_lines, team.doubles_lines);
  redirect(`/matches/${match.id}`);
}

export type ImportState = { error?: string; created?: number; skipped?: number; problems?: string[] };

export async function importSchedule(_: ImportState, form: FormData): Promise<ImportState> {
  const { supabase } = await actionContext();
  const team_id = str(form, 'team_id');
  const team = await ourTeam(supabase, team_id);
  const { rows, errors } = parseScheduleCsv(str(form, 'csv'));
  if (!rows.length) return { error: errors[0]?.message ?? 'Nothing to import', problems: errors.map((e) => `Line ${e.line}: ${e.message}`) };

  const { data: existing } = await supabase.from('matches').select('starts_at, opponent_team_id').eq('team_id', team_id);
  const seen = new Set((existing ?? []).map((m) => `${new Date(m.starts_at).toISOString()}|${m.opponent_team_id}`));
  const oppCache = new Map<string, string>();
  let created = 0;
  let skipped = 0;
  for (const r of rows) {
    const key = r.opponent.toLowerCase();
    if (!oppCache.has(key)) oppCache.set(key, await findOrCreateOpponent(supabase, rulesOf(team), r.opponent));
    const opponent_team_id = oppCache.get(key)!;
    const starts_at = zonedToUtc(r.date, r.time).toISOString();
    if (seen.has(`${starts_at}|${opponent_team_id}`)) {
      skipped++;
      continue;
    }
    const { data: m, error } = await supabase
      .from('matches')
      .insert({ team_id, opponent_team_id, starts_at, site: r.site, is_home: r.isHome })
      .select('id')
      .single();
    if (error) return { error: `Line ${r.line}: ${error.message}`, created, skipped };
    await createLines(supabase, m.id, team.singles_lines, team.doubles_lines);
    seen.add(`${starts_at}|${opponent_team_id}`);
    created++;
  }
  revalidatePath(`/teams/${team_id}`);
  return { created, skipped, problems: errors.map((e) => `Line ${e.line}: ${e.message}`) };
}

export async function setAvailability(input: { matchId: string; personId: string; status: 'yes' | 'no' | 'maybe' | null; note?: string | null }) {
  const { supabase, viewer } = await actionContext();
  if (input.status === null) {
    const { error } = await supabase.from('availability').delete().eq('match_id', input.matchId).eq('person_id', input.personId);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from('availability').upsert({
      match_id: input.matchId,
      person_id: input.personId,
      status: input.status,
      note: input.note ?? null,
      updated_by: viewer.userId,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
  }
  revalidatePath(`/matches/${input.matchId}`);
}
