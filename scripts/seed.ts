/**
 * Demo data: two of our teams (Adult 18+ 3.5 men, Mixed 18+ 7.0), four opponent teams,
 * a season of matches (past ones scored, future ones with availability), rating history,
 * notes, and two casual play sessions.
 *
 *   npm run seed            # refuses if data exists
 *   npm run seed -- --reset # wipes app tables first (never auth users)
 *
 * Uses the service-role key. Point it at local Supabase, not production.
 */
import { config } from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../src/lib/database.types';
import { mulberry32 } from '../src/lib/domain/random';
import { defaultRulesFor, validateLineup, type LineupPlayer } from '../src/lib/domain/rules';
import { planRounds } from '../src/lib/domain/scheduler';
import { quadsGames } from '../src/lib/domain/quads';
import { zonedToUtc } from '../src/lib/domain/time';

config({ path: '.env.local' });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.SUPABASE_SECRET_KEY!;
if (!url || !key) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (see .env.example)');
const db = createClient<Database>(url, key, { auth: { persistSession: false } });
const rnd = mulberry32(20261206);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const chance = (p: number) => rnd() < p;
const r2 = (n: number) => Math.round(n * 100) / 100;

function must<T>(res: { data: T; error: { message: string } | null }, what: string): NonNullable<T> {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data as NonNullable<T>;
}

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || 'captain@example.com';
const PLAYER_EMAIL = 'player@example.com';

interface Seeded { id: string; name: string; gender: 'M' | 'F'; ntrp: number; dyn: number }

async function ensureAuthUser(email: string) {
  const list = await db.auth.admin.listUsers({ perPage: 1000 });
  if (list.error) throw new Error(`listUsers: ${list.error.message}`);
  const found = list.data.users.find((u) => u.email === email);
  if (found) return found.id;
  const created = await db.auth.admin.createUser({ email, email_confirm: true });
  if (created.error || !created.data.user) throw new Error(`createUser ${email}: ${created.error?.message}`);
  return created.data.user.id;
}

async function wipe() {
  // Order matters only where FKs aren't cascading.
  for (const t of ['session_games', 'session_byes', 'session_players', 'play_sessions', 'score_events', 'notes', 'availability',
    'match_line_sets', 'match_line_players', 'match_lines', 'matches', 'team_members', 'teams', 'rating_snapshots',
    'person_external_ids', 'person_contacts', 'person_aliases', 'invites', 'people', 'app_users'] as const) {
    const col = t === 'app_users' ? 'user_id' : t === 'session_byes' || t === 'session_players' ? 'session_id'
      : t === 'match_line_sets' || t === 'match_line_players' ? 'line_id' : t === 'availability' ? 'match_id'
      : t === 'team_members' ? 'team_id' : 'id';
    const { error } = await db.from(t).delete().not(col, 'is', null);
    if (error) throw new Error(`wipe ${t}: ${error.message}`);
  }
}

const MEN = ['Marcus Bell', 'Dev Patel', 'Tom Okafor', 'Chris Lindqvist', 'Ray Delgado', 'Ben Hartley', 'Sam Whitfield', 'Jordan Reyes', 'Eli Brandt', 'Owen Mercer', 'Luis Castillo', 'Pete Navarro', 'Hank Sutter'];
const WOMEN = ['Priya Raman', 'Grace Kim', 'Tanya Brooks', 'Meg Sullivan', 'Lena Fischer', 'Carla Moreno', 'Jess Wu', 'Dana Price', 'Rachel Stone', 'Nina Alvarez'];
const OPP_MEN = ['Greg Haller', 'Vik Shah', 'Doug Pruitt', 'Anton Weiss', 'Kevin Lam', 'Mike Doyle', 'Raj Iyer', 'Phil Grant', 'Tony Russo', 'Brett Cole', 'Nate Ford', 'Scott Ames', 'Will Baxter', 'Joe Kendall', 'Ian Choi', 'Matt Lowe', 'Alan Perez', 'Gary Holt', 'Leo Marsh', 'Cal Dunn'];
const OPP_WOMEN = ['Holly Vance', 'Sara Ortiz', 'Kim Tran', 'Beth Nolan', 'Amy Reid', 'Joy Park', 'Liz Carver', 'Mia Rossi', 'Tess Hale', 'Ava Ward'];
const ALIASES: Record<string, string[]> = {
  'Marcus Bell': ['Marc', 'M. Bell'], 'Dev Patel': ['Devesh'], 'Tom Okafor': ['Tommy O'], 'Ray Delgado': ['Raymond Delgado'],
  'Greg Haller': ['Gregory Haller', 'The Wall'], 'Vik Shah': ['Vikram Shah'], 'Doug Pruitt': ['Dougie'], 'Kim Tran': ['Kimberly Tran'],
  'Priya Raman': ['P'], 'Meg Sullivan': ['Megan Sullivan'],
};

async function person(name: string, gender: 'M' | 'F', ntrp: number, opts: { ours: boolean; userId?: string }) {
  const p = must(
    await db.from('people').insert({
      full_name: name, gender, handedness: chance(0.15) ? 'L' : 'R', preferred_side: pick(['deuce', 'ad', 'either'] as const),
      user_id: opts.userId ?? null, city: opts.ours ? pick(['Maplewood', 'Westfield', 'Summit']) : pick(['Riverside', 'Oak Hill', 'Cranford', 'Millburn']),
    }).select('id').single(),
    `person ${name}`,
  );
  // Year-end NTRP history; some moved up or down.
  const prev = chance(0.2) ? ntrp - 0.5 : chance(0.1) ? ntrp + 0.5 : ntrp;
  const dynBase = ntrp - 0.25 + rnd() * 0.45;
  const rows: Database['public']['Tables']['rating_snapshots']['Insert'][] = [
    { person_id: p.id, source: 'USTA_NTRP_YE', value: prev, as_of: '2024-11-30' },
    { person_id: p.id, source: 'USTA_NTRP_YE', value: ntrp, as_of: '2025-11-30' },
  ];
  let dyn = dynBase - (ntrp - prev) * 0.4;
  for (let m = 0; m < 12; m++) {
    dyn = r2(dyn + (dynBase - dyn) * 0.3 + (rnd() - 0.5) * 0.06);
    const month = new Date(Date.UTC(2026, m, 1)).toISOString().slice(0, 10);
    rows.push({ person_id: p.id, source: 'TENNISRECORD_EST', value: dyn, as_of: month, source_url: 'https://www.tennisrecord.com/' });
  }
  if (chance(0.5)) rows.push({ person_id: p.id, source: 'UTR_DOUBLES', value: r2(ntrp * 1.75 + rnd() * 0.8), as_of: '2026-10-15' });
  if (chance(0.25)) rows.push({ person_id: p.id, source: 'UTR_P', value: r2(3 + rnd() * 1.5), as_of: '2026-09-01' });
  must(await db.from('rating_snapshots').insert(rows), 'ratings');
  if (ALIASES[name]) must(await db.from('person_aliases').insert(ALIASES[name].map((alias) => ({ person_id: p.id, alias }))), 'aliases');
  if (opts.ours) {
    const handle = name.toLowerCase().replace(/[^a-z]+/g, '.');
    must(await db.from('person_contacts').insert([
      { person_id: p.id, kind: 'email', value: `${handle}@example.com` },
      { person_id: p.id, kind: 'phone', value: `555-01${String(Math.floor(rnd() * 100)).padStart(2, '0')}` },
    ]), 'contacts');
  }
  return { id: p.id, name, gender, ntrp, dyn } satisfies Seeded;
}

function setScore(winnerUs: boolean, closeness: number) {
  // closeness in [0,1]: 1 = very close
  const loserGames = () => {
    return Math.min(5, Math.max(0, Math.round(closeness * 3.5 + rnd() * 3 - 0.5)));
  };
  const one = (usWins: boolean) => {
    const lg = loserGames();
    let w = 6, l = lg;
    let tb: [number, number] | null = null;
    if (lg === 5) { w = 7; l = chance(0.5) ? 5 : 6; if (l === 6) tb = [7, Math.floor(rnd() * 6)]; }
    return usWins
      ? { us: w, them: l, us_tb: tb?.[0] ?? null, them_tb: tb?.[1] ?? null, mtb: false }
      : { us: l, them: w, us_tb: tb?.[1] ?? null, them_tb: tb?.[0] ?? null, mtb: false };
  };
  if (chance(0.15 + closeness * 0.25)) {
    const first = one(!winnerUs);
    const second = one(winnerUs);
    const l = Math.floor(rnd() * 9);
    const mtb = winnerUs ? { us: 10, them: l, us_tb: null, them_tb: null, mtb: true } : { us: l, them: 10, us_tb: null, them_tb: null, mtb: true };
    return [first, second, mtb];
  }
  return [one(winnerUs), one(winnerUs)];
}

async function main() {
  const reset = process.argv.includes('--reset');
  const { count } = await db.from('people').select('id', { count: 'exact', head: true });
  if (count && !reset) {
    console.log('Data already present. Re-run with --reset to wipe app tables and reseed.');
    return;
  }
  if (reset) await wipe();

  const adminId = await ensureAuthUser(ADMIN_EMAIL);
  const playerUserId = await ensureAuthUser(PLAYER_EMAIL);
  must(await db.from('app_users').upsert([{ user_id: adminId, is_admin: true }, { user_id: playerUserId, is_admin: false }]), 'app_users');

  // ── people
  const me = await person('Casey Morgan', 'M', 3.5, { ours: true, userId: adminId });
  const ourMen: Seeded[] = [me];
  for (const [i, n] of MEN.entries()) ourMen.push(await person(n, 'M', i < 3 ? 3.0 : i > 10 ? 4.0 : 3.5, { ours: true, userId: n === 'Dev Patel' ? playerUserId : undefined }));
  const ourWomen: Seeded[] = [];
  for (const [i, n] of WOMEN.entries()) ourWomen.push(await person(n, 'F', i < 4 ? 3.0 : i > 7 ? 4.0 : 3.5, { ours: true }));
  const oppMen: Seeded[] = [];
  for (const [i, n] of OPP_MEN.entries()) oppMen.push(await person(n, 'M', i % 6 === 0 ? 3.0 : 3.5, { ours: false }));
  const oppWomen: Seeded[] = [];
  for (const [i, n] of OPP_WOMEN.entries()) oppWomen.push(await person(n, 'F', i < 4 ? 3.0 : i > 7 ? 4.0 : 3.5, { ours: false }));
  // A manual-only rating, to show the "unofficial" flag.
  const newbie = must(await db.from('people').insert({ full_name: 'Robin Ellis', gender: 'M', preferred_side: 'deuce' }).select('id').single(), 'newbie');
  must(await db.from('rating_snapshots').insert({ person_id: newbie.id, source: 'MANUAL', value: 3.5, as_of: '2026-08-01', entered_by: adminId }), 'manual');
  const robin: Seeded = { id: newbie.id, name: 'Robin Ellis', gender: 'M', ntrp: 3.5, dyn: 3.4 };

  // ── teams
  const adultRules = defaultRulesFor('adult', 3.5, 'men');
  const mixedRules = defaultRulesFor('mixed', 7.0);
  const base = { age_division: '18+', season: '2026-27 Winter', section: 'USTA Eastern', district: 'New Jersey', area: 'North Jersey' };
  const mkTeam = async (name: string, is_ours: boolean, rules: ReturnType<typeof defaultRulesFor>) =>
    must(await db.from('teams').insert({ name, is_ours, ...base, ...rules, created_by: adminId }).select('*').single(), `team ${name}`);
  const men35 = await mkTeam('Deuce Bigalows 3.5', true, adultRules);
  const mixed70 = await mkTeam('Net Gains 7.0 Mixed', true, mixedRules);
  const oppA = await mkTeam('Baseline Bandits', false, adultRules);
  const oppB = await mkTeam('Topspin Tavern', false, adultRules);
  const oppC = await mkTeam('Love Means Nothing', false, mixedRules);
  const oppD = await mkTeam('Drop Shot Society', false, mixedRules);

  const roster = async (teamId: string, people: Seeded[], captainId?: string, coId?: string) =>
    must(await db.from('team_members').insert(people.map((p) => ({
      team_id: teamId, person_id: p.id, role: p.id === captainId ? 'captain' as const : p.id === coId ? 'co_captain' as const : 'player' as const,
    }))), 'roster');
  const menRoster = [...ourMen.filter((m) => m.ntrp <= 3.5), robin];
  await roster(men35.id, menRoster, me.id, ourMen[4].id);
  const mixedRoster = [me, ...ourMen.filter((m) => m.ntrp !== 3.5).slice(0, 5), ourMen[5], ourMen[6], ...ourWomen];
  await roster(mixed70.id, mixedRoster, me.id, ourWomen[5].id);
  const oppRosters = new Map<string, Seeded[]>([
    [oppA.id, oppMen.slice(0, 10)],
    [oppB.id, oppMen.slice(10, 20)],
    [oppC.id, [...oppMen.slice(0, 4), ...oppMen.slice(12, 15), ...oppWomen.slice(0, 6)]],
    [oppD.id, [...oppMen.slice(5, 9), ...oppMen.slice(16, 19), ...oppWomen.slice(4, 10)]],
  ]);
  for (const [tid, ps] of oppRosters) await roster(tid, ps);

  // ── season
  const now = new Date();
  const schedule: { team: typeof men35; opp: typeof oppA; date: string; time: string; home: boolean }[] = [];
  const menDates = ['2026-10-11', '2026-10-25', '2026-11-08', '2026-11-22', '2026-12-06', '2026-12-13', '2027-01-10', '2027-01-24', '2027-02-07', '2027-02-21'];
  menDates.forEach((d, i) => schedule.push({ team: men35, opp: i % 2 ? oppB : oppA, date: d, time: i % 3 ? '18:30' : '10:00', home: i % 2 === 0 }));
  const mixedDates = ['2026-10-17', '2026-10-31', '2026-11-14', '2026-11-28', '2026-12-12', '2027-01-16', '2027-01-30', '2027-02-13'];
  mixedDates.forEach((d, i) => schedule.push({ team: mixed70, opp: i % 2 ? oppD : oppC, date: d, time: '19:00', home: i % 2 === 1 }));

  const sites = { home: 'Maplewood Racquet Club', away: ['Riverside Tennis Center', 'Oak Hill Indoor', 'Cranford Racquet'] };
  const pastMatches: string[] = [];
  for (const s of schedule) {
    const starts = zonedToUtc(s.date, s.time);
    const past = starts < now && s.date !== '2026-12-06';
    const m = must(await db.from('matches').insert({
      team_id: s.team.id, opponent_team_id: s.opp.id, starts_at: starts.toISOString(), is_home: s.home,
      site: s.home ? sites.home : pick(sites.away), status: past ? 'completed' : 'scheduled', created_by: adminId,
    }).select('id').single(), 'match');
    const lineDefs = [
      ...Array.from({ length: s.team.singles_lines }, (_, i) => ({ match_id: m.id, kind: 'singles' as const, line_number: i + 1 })),
      ...Array.from({ length: s.team.doubles_lines }, (_, i) => ({ match_id: m.id, kind: 'doubles' as const, line_number: i + 1 })),
    ];
    const lines = must(await db.from('match_lines').insert(lineDefs).select('*'), 'lines');
    lines.sort((a, b) => (a.kind === b.kind ? a.line_number - b.line_number : a.kind === 'singles' ? -1 : 1));
    const ours = s.team.id === men35.id ? menRoster : mixedRoster;
    const theirs = oppRosters.get(s.opp.id)!;

    // Availability
    const avail = ours.map((p) => {
      const r = rnd();
      const status = past ? (r < 0.75 ? 'yes' : r < 0.85 ? 'maybe' : 'no') : (r < 0.45 ? 'yes' : r < 0.55 ? 'maybe' : r < 0.68 ? 'no' : null);
      return status ? { match_id: m.id, person_id: p.id, status: status as 'yes' | 'no' | 'maybe', updated_by: adminId,
        note: status === 'maybe' && chance(0.5) ? pick(['Can only play after 7', 'Knee is iffy', 'Might be traveling', 'Prefer doubles']) : null } : null;
    }).filter((x) => x !== null);
    if (avail.length) must(await db.from('availability').insert(avail), 'availability');
    if (!past) {
      // Draft lineup for the very next match of each team, so the builder has something to show.
      if (s.date === '2026-12-12' || s.date === '2026-12-13') await draftLineup(lines, ours, avail.filter((a) => a.status === 'yes').map((a) => a.person_id), s.team);
      continue;
    }
    pastMatches.push(m.id);

    // Lineups: pick available players that satisfy the rules.
    const yes = new Set(avail.filter((a) => a.status !== 'no').map((a) => a.person_id));
    const usPlayers = await draftLineup(lines, ours, [...yes], s.team);
    const used = new Set<string>();
    for (const l of lines) {
      const n = l.kind === 'singles' ? 1 : 2;
      let them: Seeded[];
      if (s.team.league_type === 'mixed') {
        const mm = theirs.filter((p) => p.gender === 'M' && !used.has(p.id));
        const ff = theirs.filter((p) => p.gender === 'F' && !used.has(p.id));
        const man = pick(mm);
        const woman = pick(ff.filter((f) => f.ntrp + man.ntrp <= 7.0)) ?? ff[0];
        them = [man, woman];
      } else {
        them = theirs.filter((p) => !used.has(p.id)).sort(() => rnd() - 0.5).slice(0, n);
      }
      them.forEach((p) => used.add(p.id));
      const us = usPlayers.get(l.id) ?? [];
      if (us.length !== n) continue;
      const diff = us.reduce((x, p) => x + p.dyn, 0) - them.reduce((x, p) => x + p.dyn, 0);
      const pUs = 1 / (1 + Math.exp(-diff * 2.5)) * 0.85 + 0.075;
      const winUs = rnd() < pUs;
      const sets = setScore(winUs, 1 - Math.min(1, Math.abs(diff)));
      must(await db.from('match_line_players').insert(them.map((p, i) => ({ line_id: l.id, side: 'them' as const, slot: i + 1, person_id: p.id }))), 'them');
      must(await db.from('match_line_sets').insert(sets.map((st, i) => ({
        line_id: l.id, set_number: i + 1, us_games: st.us, them_games: st.them, us_tiebreak: st.us_tb, them_tiebreak: st.them_tb, is_match_tiebreak: st.mtb,
      }))), 'sets');
      must(await db.from('match_lines').update({ winner: winUs ? 'us' : 'them', outcome: 'played' }).eq('id', l.id), 'winner');
      must(await db.from('score_events').insert({
        line_id: l.id, match_id: m.id, edited_by: chance(0.6) ? adminId : playerUserId, before: null,
        after: { winner: winUs ? 'us' : 'them', outcome: 'played', sets, them: them.map((p) => p.id) },
      }), 'score event');
    }
  }

  async function draftLineup(lines: { id: string; kind: 'singles' | 'doubles'; line_number: number }[], ours: Seeded[], availableIds: string[], team: typeof men35) {
    const rules = { ...team, level: Number(team.level), combined_limit: team.combined_limit === null ? null : Number(team.combined_limit), individual_max: team.individual_max === null ? null : Number(team.individual_max), partner_gap_max: team.partner_gap_max === null ? null : Number(team.partner_gap_max) };
    const pool = ours.filter((p) => availableIds.includes(p.id)).sort((a, b) => b.dyn - a.dyn);
    const players: Record<string, LineupPlayer> = Object.fromEntries(ours.map((p) => [p.id, { id: p.id, name: p.name, gender: p.gender, ntrp: p.ntrp, ntrpOfficial: true, onRoster: true, availability: 'yes' as const }]));
    const out = new Map<string, Seeded[]>();
    const used = new Set<string>();
    for (const l of lines) {
      const free = pool.filter((p) => !used.has(p.id));
      let chosen: Seeded[] = [];
      if (l.kind === 'singles') chosen = free.slice(0, 1);
      else if (team.league_type === 'mixed') {
        for (const man of free.filter((p) => p.gender === 'M')) {
          const woman = free.find((w) => w.gender === 'F' && w.ntrp + man.ntrp <= 7.0 && man.ntrp <= 4 && w.ntrp <= 4);
          if (woman) { chosen = [man, woman]; break; }
        }
      } else chosen = free.slice(0, 2);
      const check = validateLineup(rules, [{ key: l.id, kind: l.kind, lineNumber: l.line_number, playerIds: chosen.map((c) => c.id) }], players);
      if (check.errorCount) continue;
      chosen.forEach((c) => used.add(c.id));
      out.set(l.id, chosen);
      if (chosen.length) must(await db.from('match_line_players').insert(chosen.map((p, i) => ({ line_id: l.id, side: 'us' as const, slot: i + 1, person_id: p.id }))), 'us');
    }
    return out;
  }

  // ── notes
  const note = async (row: Database['public']['Tables']['notes']['Insert']) => must(await db.from('notes').insert({ author_id: adminId, ...row }), 'note');
  const byName = (n: string) => [...ourMen, ...ourWomen, ...oppMen, ...oppWomen].find((p) => p.name === n)!;
  await note({ subject: 'person', person_id: byName('Greg Haller').id, body: 'Pusher. Gets everything back, no pace. Come to net behind deep approaches — his passing shots are weak, lobs are good.' });
  await note({ subject: 'person', person_id: byName('Vik Shah').id, body: 'Lefty with a big slice serve wide on the ad side. Stand a step left. Backhand breaks down under pressure.' });
  await note({ subject: 'person', person_id: byName('Vik Shah').id, body: 'Rated 3.5 but plays like a 4.0 in doubles. Poaches a lot — hit behind him.', author_id: playerUserId });
  await note({ subject: 'person', person_id: byName('Kim Tran').id, body: 'Very steady at net in mixed. Will target our weaker player relentlessly.' });
  await note({ subject: 'person', person_id: byName('Holly Vance').id, body: 'Great lob. Usually plays the ad side with Greg on line 1.' });
  await note({ subject: 'person', person_id: byName('Tom Okafor').id, body: 'Prefers deuce side. Strong serve, struggles with low balls. Great in third-set tiebreaks.' });
  const pair = (a: string, b: string) => [byName(a).id, byName(b).id].sort();
  const [pa, pb] = pair('Marcus Bell', 'Ray Delgado');
  await note({ subject: 'pairing', person_id: pa, person2_id: pb, body: 'Great chemistry — both like to serve and volley. Marcus on deuce.' });
  const [pc, pd] = pair('Priya Raman', 'Ben Hartley');
  await note({ subject: 'pairing', person_id: pc, person2_id: pd, body: 'Communication issues on lobs down the middle. Pair only if needed.' });
  const [pe, pf] = pair('Greg Haller', 'Doug Pruitt');
  await note({ subject: 'pairing', person_id: pe, person2_id: pf, body: 'Their #1 doubles team. Both stay back; we beat them by attacking.' });
  await note({ subject: 'team', team_id: oppA.id, body: 'Stacks line 1 doubles. Home courts are slow hard courts with bad lighting on court 3.' });
  await note({ subject: 'team', team_id: men35.id, body: 'Playoffs need 4 wins out of the remaining 5. Keep Dev and Sam together at D1 if both are in.' });
  if (pastMatches[0]) await note({ subject: 'match', match_id: pastMatches[0], body: 'Played indoors due to rain. Their D2 team retired in the 3rd at 4-6 6-3 2-1 originally — we agreed to record it as played.' });

  // ── casual play
  const practice = must(await db.from('play_sessions').insert({
    kind: 'practice', sport: 'tennis', title: 'Saturday round robin', played_on: '2026-11-28', location: 'Maplewood Racquet Club',
    courts: 2, rounds_planned: 4, seed: 4242, current_round: 4, closed: true, created_by: adminId,
  }).select('*').single(), 'practice');
  const prPlayers = [...ourMen.slice(0, 6), ...ourWomen.slice(3, 6)];
  const roster9 = prPlayers.map((p, i) => ({ id: p.id, rating: p.dyn, arrivedRound: i === 8 ? 2 : 1, leftAfterRound: i === 0 ? 3 : null }));
  must(await db.from('session_players').insert(roster9.map((p) => ({ session_id: practice.id, person_id: p.id, rating: p.rating, arrived_round: p.arrivedRound, left_after_round: p.leftAfterRound }))), 'sp');
  const rounds = planRounds(roster9, [], 1, 4, { courts: 2, seed: 4242 });
  for (const r of rounds) {
    if (r.games.length) must(await db.from('session_games').insert(r.games.map((g) => {
      const a = 6, b = Math.floor(rnd() * 6);
      const aw = chance(0.5);
      return { session_id: practice.id, round: r.round, court: g.court, a1: g.a[0], a2: g.a[1] ?? null, b1: g.b[0], b2: g.b[1] ?? null, score_a: aw ? a : b, score_b: aw ? b : a };
    })), 'games');
    if (r.byes.length) must(await db.from('session_byes').insert(r.byes.map((id) => ({ session_id: practice.id, round: r.round, person_id: id }))), 'byes');
  }
  const quads = must(await db.from('play_sessions').insert({
    kind: 'quads', sport: 'pickleball', title: 'Pickleball quads', played_on: '2026-12-05', location: 'Westfield Y', courts: 1, rounds_planned: 3, current_round: 2, created_by: adminId,
  }).select('*').single(), 'quads');
  const four = [ourMen[1], ourWomen[0], ourMen[7], ourWomen[6]];
  must(await db.from('session_players').insert(four.map((p, i) => ({ session_id: quads.id, person_id: p.id, slot: i + 1, rating: r2(3 + rnd()) }))), 'qp');
  const qg = quadsGames(four.map((p) => p.id) as [string, string, string, string]);
  must(await db.from('session_games').insert(qg.map((g, i) => ({
    session_id: quads.id, round: g.round, court: 1, a1: g.a[0], a2: g.a[1], b1: g.b[0], b2: g.b[1],
    score_a: i < 2 ? [11, 8][i] : null, score_b: i < 2 ? [7, 11][i] : null,
  }))), 'qg');

  console.log(`Seeded. Sign in as ${ADMIN_EMAIL} (admin, captain) or ${PLAYER_EMAIL} (player). Local emails: http://127.0.0.1:54324`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
