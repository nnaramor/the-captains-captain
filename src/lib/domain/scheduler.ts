/**
 * Multi-court practice scheduler (tennis or pickleball doubles, optional singles on a spare court).
 *
 * Rounds are generated one at a time from the players present that round plus everything that
 * has already happened (played or planned), so late arrivals and early leavers only require
 * re-planning the rounds that haven't been played.
 */
import { mulberry32, shuffle } from './random';

export interface RosterEntry {
  id: string;
  rating: number | null;
  arrivedRound: number; // first round they can play (1-based)
  leftAfterRound: number | null; // last round they played, or null if still here
}

export interface Game {
  round: number;
  court: number;
  a: string[]; // 1 or 2 ids
  b: string[];
}

export interface Round {
  round: number;
  games: Game[];
  byes: string[];
}

export interface Weights {
  partnerRepeat: number;
  opponentRepeat: number;
  balance: number; // per point of team-rating difference
  courtSpread: number; // per point of rating spread on a court
}

export const DEFAULT_WEIGHTS: Weights = { partnerRepeat: 10, opponentRepeat: 2.5, balance: 4, courtSpread: 0.5 };

export interface PlanOptions {
  courts: number;
  seed: number;
  allowSingles?: boolean;
  weights?: Partial<Weights>;
  restarts?: number;
}

const pairKey = (x: string, y: string) => (x < y ? `${x}|${y}` : `${y}|${x}`);

export class History {
  partners = new Map<string, number>();
  opponents = new Map<string, number>();
  games = new Map<string, number>();
  byes = new Map<string, number>();
  lastBye = new Map<string, number>();

  constructor(rounds: Round[] = []) {
    for (const r of rounds) this.add(r);
  }

  add(r: Round) {
    for (const g of r.games) {
      for (const side of [g.a, g.b]) {
        for (const id of side) this.games.set(id, (this.games.get(id) ?? 0) + 1);
        if (side.length === 2) inc(this.partners, pairKey(side[0], side[1]));
      }
      for (const x of g.a) for (const y of g.b) inc(this.opponents, pairKey(x, y));
    }
    for (const id of r.byes) {
      inc(this.byes, id);
      this.lastBye.set(id, r.round);
    }
  }

  partnerCount(x: string, y: string) {
    return this.partners.get(pairKey(x, y)) ?? 0;
  }
  opponentCount(x: string, y: string) {
    return this.opponents.get(pairKey(x, y)) ?? 0;
  }
}

function inc(m: Map<string, number>, k: string) {
  m.set(k, (m.get(k) ?? 0) + 1);
}

export function activeIn(roster: RosterEntry[], round: number): RosterEntry[] {
  return roster.filter((p) => p.arrivedRound <= round && (p.leftAfterRound === null || round <= p.leftAfterRound));
}

interface Ctx {
  h: History;
  w: Weights;
  rating: Map<string, number>;
}

function ratingOf(ctx: Ctx, id: string) {
  return ctx.rating.get(id)!;
}

/** Cost of a doubles game a1+a2 vs b1+b2. */
function doublesCost(ctx: Ctx, a: [string, string], b: [string, string]): number {
  const { h, w } = ctx;
  const pa = h.partnerCount(a[0], a[1]);
  const pb = h.partnerCount(b[0], b[1]);
  let c = w.partnerRepeat * (pa * pa + pa + pb * pb + pb);
  for (const x of a) for (const y of b) {
    const o = h.opponentCount(x, y);
    c += w.opponentRepeat * (o * o + o) / 2;
  }
  const ra = ratingOf(ctx, a[0]) + ratingOf(ctx, a[1]);
  const rb = ratingOf(ctx, b[0]) + ratingOf(ctx, b[1]);
  c += w.balance * Math.abs(ra - rb);
  const rs = [...a, ...b].map((id) => ratingOf(ctx, id));
  c += w.courtSpread * (Math.max(...rs) - Math.min(...rs));
  return c;
}

/** Best split of four players into two teams, with its cost. */
function bestSplit(ctx: Ctx, four: string[]): { a: [string, string]; b: [string, string]; cost: number } {
  const [p, q, r, s] = four;
  const options: [[string, string], [string, string]][] = [
    [[p, q], [r, s]],
    [[p, r], [q, s]],
    [[p, s], [q, r]],
  ];
  let best = { a: options[0][0], b: options[0][1], cost: Infinity };
  for (const [a, b] of options) {
    const cost = doublesCost(ctx, a, b);
    if (cost < best.cost) best = { a, b, cost };
  }
  return best;
}

function singlesCost(ctx: Ctx, x: string, y: string): number {
  const o = ctx.h.opponentCount(x, y);
  return ctx.w.opponentRepeat * (o * o + o) + ctx.w.balance * Math.abs(ratingOf(ctx, x) - ratingOf(ctx, y));
}

/** Pick who sits: those who have played the most, then fewest byes, then longest since last bye. */
function chooseByes(ids: string[], count: number, h: History, rnd: () => number): string[] {
  if (count <= 0) return [];
  const keyed = shuffle(ids, rnd).map((id) => ({
    id,
    games: h.games.get(id) ?? 0,
    byes: h.byes.get(id) ?? 0,
    last: h.lastBye.get(id) ?? -1,
  }));
  keyed.sort((x, y) => y.games - x.games || x.byes - y.byes || x.last - y.last);
  return keyed.slice(0, count).map((k) => k.id);
}

export function generateRound(
  round: number,
  present: { id: string; rating: number | null }[],
  history: History,
  opts: PlanOptions,
): Round {
  const w = { ...DEFAULT_WEIGHTS, ...(opts.weights ?? {}) };
  const rnd = mulberry32((opts.seed ^ (round * 2654435761)) >>> 0);
  const known = present.map((p) => p.rating).filter((x): x is number => x !== null);
  const mean = known.length ? known.reduce((s, x) => s + x, 0) / known.length : 0;
  const rating = new Map(present.map((p) => [p.id, p.rating ?? mean]));
  const ctx: Ctx = { h: history, w, rating };

  const n = present.length;
  const doublesCourts = Math.min(opts.courts, Math.floor(n / 4));
  let leftover = n - doublesCourts * 4;
  const singlesCourt = !!opts.allowSingles && leftover >= 2 && doublesCourts < opts.courts;
  const playing = doublesCourts * 4 + (singlesCourt ? 2 : 0);
  leftover = n - playing;

  const byes = chooseByes(present.map((p) => p.id), leftover, history, rnd);
  const byeSet = new Set(byes);
  const players = present.map((p) => p.id).filter((id) => !byeSet.has(id));

  const restarts = opts.restarts ?? 40;
  let best: { groups: string[][]; cost: number } | null = null;

  for (let r = 0; r < restarts; r++) {
    const order = shuffle(players, rnd);
    const groups: string[][] = [];
    for (let i = 0; i < doublesCourts; i++) groups.push(order.slice(i * 4, i * 4 + 4));
    if (singlesCourt) groups.push(order.slice(doublesCourts * 4, doublesCourts * 4 + 2));
    const groupCost = (g: string[]) => (g.length === 4 ? bestSplit(ctx, g).cost : singlesCost(ctx, g[0], g[1]));
    const costs = groups.map(groupCost);

    // Hill-climb: swap players between groups while it helps.
    let improved = true;
    while (improved) {
      improved = false;
      for (let gi = 0; gi < groups.length; gi++) {
        for (let gj = gi + 1; gj < groups.length; gj++) {
          for (let xi = 0; xi < groups[gi].length; xi++) {
            for (let yi = 0; yi < groups[gj].length; yi++) {
              const gA = [...groups[gi]];
              const gB = [...groups[gj]];
              [gA[xi], gB[yi]] = [gB[yi], gA[xi]];
              const cA = groupCost(gA);
              const cB = groupCost(gB);
              if (cA + cB < costs[gi] + costs[gj] - 1e-9) {
                groups[gi] = gA;
                groups[gj] = gB;
                costs[gi] = cA;
                costs[gj] = cB;
                improved = true;
              }
            }
          }
        }
      }
    }
    const total = costs.reduce((s, c) => s + c, 0);
    if (!best || total < best.cost - 1e-9) best = { groups: groups.map((g) => [...g]), cost: total };
  }

  const groups = best?.groups ?? [];
  // Stronger courts first so court 1 is the "top" court.
  const avg = (g: string[]) => g.reduce((s, id) => s + rating.get(id)!, 0) / g.length;
  const doubles = groups.filter((g) => g.length === 4).sort((x, y) => avg(y) - avg(x));
  const singles = groups.filter((g) => g.length === 2);

  const games: Game[] = [];
  doubles.forEach((g, i) => {
    const s = bestSplit(ctx, g);
    games.push({ round, court: i + 1, a: s.a, b: s.b });
  });
  singles.forEach((g, i) => games.push({ round, court: doubles.length + i + 1, a: [g[0]], b: [g[1]] }));
  return { round, games, byes };
}

/**
 * Plan rounds [fromRound .. toRound] given everything that already happened in earlier rounds.
 * Players who arrive late or leave early are handled by `arrivedRound` / `leftAfterRound`.
 */
export function planRounds(
  roster: RosterEntry[],
  pastRounds: Round[],
  fromRound: number,
  toRound: number,
  opts: PlanOptions,
): Round[] {
  const h = new History(pastRounds.filter((r) => r.round < fromRound));
  const out: Round[] = [];
  for (let round = fromRound; round <= toRound; round++) {
    const present = activeIn(roster, round).map((p) => ({ id: p.id, rating: p.rating }));
    const r = generateRound(round, present, h, opts);
    h.add(r);
    out.push(r);
  }
  return out;
}

/** Diagnostics used by tests and the UI ("2 repeat partners"). */
export function scheduleStats(rounds: Round[]) {
  const h = new History();
  let repeatPartners = 0;
  let repeatOpponents = 0;
  for (const r of rounds) {
    for (const g of r.games) {
      if (g.a.length === 2 && h.partnerCount(g.a[0], g.a[1]) > 0) repeatPartners++;
      if (g.b.length === 2 && h.partnerCount(g.b[0], g.b[1]) > 0) repeatPartners++;
      for (const x of g.a) for (const y of g.b) if (h.opponentCount(x, y) > 0) repeatOpponents++;
    }
    h.add(r);
  }
  return { repeatPartners, repeatOpponents, byes: Object.fromEntries(h.byes), games: Object.fromEntries(h.games) };
}
