'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { actionContext } from '@/lib/auth';
import { playRating } from '@/lib/domain/ratings';
import { planRounds, type Round } from '@/lib/domain/scheduler';
import { quadsGames } from '@/lib/domain/quads';
import { ratingsFor } from '@/lib/queries';
import type { Supa } from '@/lib/supabase/server';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

export async function createSession(form: FormData) {
  const { supabase } = await actionContext();
  const kind = str(form, 'kind') as 'quads' | 'practice';
  const { data, error } = await supabase
    .from('play_sessions')
    .insert({
      kind,
      sport: (str(form, 'sport') || 'tennis') as 'tennis' | 'pickleball',
      title: str(form, 'title') || null,
      played_on: str(form, 'played_on') || undefined,
      location: str(form, 'location') || null,
      courts: kind === 'quads' ? 1 : Number(str(form, 'courts') || 2),
      rounds_planned: kind === 'quads' ? 3 : Number(str(form, 'rounds') || 4),
      allow_singles: form.get('allow_singles') === 'on',
    })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  redirect(`/play/${data.id}`);
}

async function loadSession(supabase: Supa, id: string) {
  const { data, error } = await supabase.from('play_sessions').select('*').eq('id', id).single();
  if (error) throw new Error(error.message);
  return data;
}

export async function addSessionPlayer(sessionId: string, personId: string) {
  const { supabase } = await actionContext();
  const s = await loadSession(supabase, sessionId);
  const { data: existing } = await supabase.from('session_players').select('person_id, slot').eq('session_id', sessionId);
  if ((existing ?? []).some((p) => p.person_id === personId)) return;
  if (s.kind === 'quads' && (existing ?? []).length >= 4) throw new Error('Quads is four players. Start a practice session for more.');
  const ratings = await ratingsFor(supabase, [personId]);
  const usedSlots = new Set((existing ?? []).map((p) => p.slot));
  const { error } = await supabase.from('session_players').insert({
    session_id: sessionId,
    person_id: personId,
    rating: playRating(ratings.get(personId) ?? [], s.sport),
    slot: s.kind === 'quads' ? [1, 2, 3, 4].find((n) => !usedSlots.has(n)) : null,
    arrived_round: s.current_round + 1,
  });
  if (error) throw new Error(error.message);
  await replanIfStarted(supabase, sessionId);
  revalidatePath(`/play/${sessionId}`);
}

export async function quickAddGuest(sessionId: string, name: string, gender: 'M' | 'F' | 'X', rating: number | null) {
  const { supabase } = await actionContext();
  const { data, error } = await supabase.from('people').insert({ full_name: name.trim(), gender }).select('id').single();
  if (error) throw new Error(error.message);
  if (rating !== null) await supabase.from('rating_snapshots').insert({ person_id: data.id, source: 'MANUAL', value: rating, as_of: new Date().toISOString().slice(0, 10) });
  await addSessionPlayer(sessionId, data.id);
}

export async function setPlayerRating(sessionId: string, personId: string, rating: number | null) {
  const { supabase } = await actionContext();
  await supabase.from('session_players').update({ rating }).eq('session_id', sessionId).eq('person_id', personId);
  revalidatePath(`/play/${sessionId}`);
}

/** Leaving: they finish the current round; later rounds are re-planned without them. Before play starts, just remove. */
export async function playerLeaves(sessionId: string, personId: string) {
  const { supabase } = await actionContext();
  const s = await loadSession(supabase, sessionId);
  const { data: games } = await supabase.from('session_games').select('id').eq('session_id', sessionId).or(`a1.eq.${personId},a2.eq.${personId},b1.eq.${personId},b2.eq.${personId}`).lte('round', s.current_round);
  if (s.current_round === 0 || !(games ?? []).length) {
    await supabase.from('session_byes').delete().eq('session_id', sessionId).eq('person_id', personId);
    const { data: planned } = await supabase.from('session_games').select('id').eq('session_id', sessionId).or(`a1.eq.${personId},a2.eq.${personId},b1.eq.${personId},b2.eq.${personId}`);
    if ((planned ?? []).length) await supabase.from('session_games').delete().in('id', planned!.map((g) => g.id));
    await supabase.from('session_players').delete().eq('session_id', sessionId).eq('person_id', personId);
  } else {
    await supabase.from('session_players').update({ left_after_round: s.current_round }).eq('session_id', sessionId).eq('person_id', personId);
  }
  await replanIfStarted(supabase, sessionId);
  revalidatePath(`/play/${sessionId}`);
}

export async function playerReturns(sessionId: string, personId: string) {
  const { supabase } = await actionContext();
  const s = await loadSession(supabase, sessionId);
  await supabase.from('session_players').update({ left_after_round: null, arrived_round: s.current_round + 1 }).eq('session_id', sessionId).eq('person_id', personId);
  await replanIfStarted(supabase, sessionId);
  revalidatePath(`/play/${sessionId}`);
}

async function replanIfStarted(supabase: Supa, sessionId: string) {
  const { count } = await supabase.from('session_games').select('id', { count: 'exact', head: true }).eq('session_id', sessionId);
  if (count) await plan(supabase, sessionId);
}

/** (Re)generate every round after the current one from the roster as it stands now. */
async function plan(supabase: Supa, sessionId: string) {
  const s = await loadSession(supabase, sessionId);
  const { data: players, error } = await supabase.from('session_players').select('*').eq('session_id', sessionId);
  if (error) throw new Error(error.message);

  if (s.kind === 'quads') {
    if (s.current_round > 0) return; // quads rotation is fixed once started
    const four = [...(players ?? [])].sort((a, b) => (a.slot ?? 9) - (b.slot ?? 9)).map((p) => p.person_id);
    if (four.length !== 4) throw new Error('Quads needs exactly four players');
    await supabase.from('session_games').delete().eq('session_id', sessionId);
    const games = quadsGames(four as [string, string, string, string]).map((g) => ({
      session_id: sessionId, round: g.round, court: 1, a1: g.a[0], a2: g.a[1], b1: g.b[0], b2: g.b[1],
    }));
    const { error: e } = await supabase.from('session_games').insert(games);
    if (e) throw new Error(e.message);
    return;
  }

  const [{ data: games }, { data: byes }] = await Promise.all([
    supabase.from('session_games').select('*').eq('session_id', sessionId).lte('round', s.current_round),
    supabase.from('session_byes').select('*').eq('session_id', sessionId).lte('round', s.current_round),
  ]);
  const past: Round[] = [];
  for (let r = 1; r <= s.current_round; r++) {
    past.push({
      round: r,
      games: (games ?? []).filter((g) => g.round === r).map((g) => ({
        round: r, court: g.court, a: [g.a1, g.a2].filter(Boolean) as string[], b: [g.b1, g.b2].filter(Boolean) as string[],
      })),
      byes: (byes ?? []).filter((b) => b.round === r).map((b) => b.person_id),
    });
  }
  const roster = (players ?? []).map((p) => ({
    id: p.person_id,
    rating: p.rating === null ? null : Number(p.rating),
    arrivedRound: p.arrived_round,
    leftAfterRound: p.left_after_round,
  }));
  const from = s.current_round + 1;
  await supabase.from('session_games').delete().eq('session_id', sessionId).gte('round', from);
  await supabase.from('session_byes').delete().eq('session_id', sessionId).gte('round', from);
  if (from > s.rounds_planned) return;
  const rounds = planRounds(roster, past, from, s.rounds_planned, {
    courts: s.courts, seed: s.seed, allowSingles: s.allow_singles, weights: { balance: 4 * Number(s.balance_weight) },
  });
  const gameRows = rounds.flatMap((r) => r.games.map((g) => ({
    session_id: sessionId, round: r.round, court: g.court, a1: g.a[0], a2: g.a[1] ?? null, b1: g.b[0], b2: g.b[1] ?? null,
  })));
  const byeRows = rounds.flatMap((r) => r.byes.map((id) => ({ session_id: sessionId, round: r.round, person_id: id })));
  if (gameRows.length) {
    const { error: e } = await supabase.from('session_games').insert(gameRows);
    if (e) throw new Error(e.message);
  }
  if (byeRows.length) {
    const { error: e } = await supabase.from('session_byes').insert(byeRows);
    if (e) throw new Error(e.message);
  }
}

export async function planSession(sessionId: string) {
  const { supabase } = await actionContext();
  await plan(supabase, sessionId);
  revalidatePath(`/play/${sessionId}`);
}

export async function reshuffle(sessionId: string) {
  const { supabase } = await actionContext();
  await supabase.from('play_sessions').update({ seed: Math.floor(Math.random() * 1e6) }).eq('id', sessionId);
  await plan(supabase, sessionId);
  revalidatePath(`/play/${sessionId}`);
}

export async function setSessionShape(sessionId: string, patch: { courts?: number; rounds_planned?: number; allow_singles?: boolean; balance_weight?: number }) {
  const { supabase } = await actionContext();
  const { error } = await supabase.from('play_sessions').update(patch).eq('id', sessionId);
  if (error) throw new Error(error.message);
  await replanIfStarted(supabase, sessionId);
  revalidatePath(`/play/${sessionId}`);
}

export async function startRound(sessionId: string, round: number) {
  const { supabase } = await actionContext();
  const s = await loadSession(supabase, sessionId);
  if (round > s.current_round) await supabase.from('play_sessions').update({ current_round: round }).eq('id', sessionId);
  revalidatePath(`/play/${sessionId}`);
}

export async function saveGameScore(sessionId: string, gameId: string, a: number | null, b: number | null) {
  const { supabase } = await actionContext();
  const { data: g, error } = await supabase.from('session_games').update({ score_a: a, score_b: b }).eq('id', gameId).select('round').single();
  if (error) throw new Error(error.message);
  // Scoring a round means it has started.
  const s = await loadSession(supabase, sessionId);
  if (g.round > s.current_round) await supabase.from('play_sessions').update({ current_round: g.round }).eq('id', sessionId);
  revalidatePath(`/play/${sessionId}`);
}

export async function closeSession(form: FormData) {
  const { supabase } = await actionContext();
  const id = str(form, 'id');
  await supabase.from('play_sessions').update({ closed: form.get('closed') === 'true' }).eq('id', id);
  revalidatePath(`/play/${id}`);
}

export async function deleteSession(form: FormData) {
  const { supabase } = await actionContext();
  await supabase.from('play_sessions').delete().eq('id', str(form, 'id'));
  redirect('/play');
}
