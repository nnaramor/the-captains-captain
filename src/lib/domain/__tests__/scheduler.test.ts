import { describe, expect, it } from 'vitest';
import { planRounds, scheduleStats, type RosterEntry } from '../scheduler';
import { quadsGames, standings } from '../quads';

const roster = (n: number, ratings?: number[]): RosterEntry[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, rating: ratings?.[i] ?? 3 + (i % 5) * 0.25, arrivedRound: 1, leftAfterRound: null }));

describe('quads', () => {
  it('everyone partners everyone exactly once', () => {
    const games = quadsGames(['A', 'B', 'C', 'D']);
    const pairs = games.flatMap((g) => [g.a.join(''), g.b.join('')]).sort();
    expect(pairs).toEqual(['AB', 'AC', 'AD', 'BC', 'BD', 'CD']);
  });
  it('standings total games won', () => {
    const games = quadsGames(['A', 'B', 'C', 'D']).map((g, i) => ({ ...g, score_a: [6, 4, 6][i], score_b: [3, 6, 2][i] }));
    const s = standings(games);
    expect(s[0]).toMatchObject({ id: 'A', pointsFor: 16, wins: 2 });
  });
});

describe('practice scheduler', () => {
  it('8 players, 2 courts, 3 rounds: no repeat partners', () => {
    const rounds = planRounds(roster(8), [], 1, 3, { courts: 2, seed: 42 });
    expect(rounds).toHaveLength(3);
    for (const r of rounds) {
      expect(r.games).toHaveLength(2);
      expect(r.byes).toHaveLength(0);
      const ids = r.games.flatMap((g) => [...g.a, ...g.b]);
      expect(new Set(ids).size).toBe(8);
    }
    expect(scheduleStats(rounds).repeatPartners).toBe(0);
  });

  it('is deterministic for a seed', () => {
    const a = planRounds(roster(10), [], 1, 4, { courts: 2, seed: 7 });
    const b = planRounds(roster(10), [], 1, 4, { courts: 2, seed: 7 });
    expect(a).toEqual(b);
  });

  it('spreads byes evenly: 10 players, 2 courts, 5 rounds → each sits once', () => {
    const rounds = planRounds(roster(10), [], 1, 5, { courts: 2, seed: 1 });
    const { byes } = scheduleStats(rounds);
    expect(Object.values(byes).every((b) => b === 1)).toBe(true);
    expect(Object.keys(byes)).toHaveLength(10);
  });

  it('court count caps play: 12 players, 2 courts → 4 byes per round', () => {
    const rounds = planRounds(roster(12), [], 1, 3, { courts: 2, seed: 3 });
    rounds.forEach((r) => expect(r.byes).toHaveLength(4));
    const { byes } = scheduleStats(rounds);
    expect(Math.max(...Object.values(byes))).toBe(1);
  });

  it('balances team ratings on a court', () => {
    const rounds = planRounds(roster(4, [4.0, 3.0, 3.5, 3.5]), [], 1, 1, { courts: 1, seed: 5 });
    const g = rounds[0].games[0];
    const sum = (ids: string[]) => ids.map((id) => ({ p1: 4, p2: 3, p3: 3.5, p4: 3.5 })[id]!).reduce((s, x) => s + x, 0);
    expect(sum(g.a)).toBe(sum(g.b));
  });

  it('late arrival and early leaver', () => {
    const r = roster(9);
    r[8] = { ...r[8], arrivedRound: 3 };
    r[0] = { ...r[0], leftAfterRound: 2 };
    const rounds = planRounds(r, [], 1, 4, { courts: 2, seed: 9 });
    const plays = (round: number, id: string) =>
      rounds[round - 1].games.some((g) => [...g.a, ...g.b].includes(id)) || rounds[round - 1].byes.includes(id);
    expect(plays(1, 'p9')).toBe(false);
    expect(plays(3, 'p9')).toBe(true);
    expect(plays(3, 'p1')).toBe(false);
    // The late arrival has played least, so they are not the one sitting in round 3.
    expect(rounds[2].byes).not.toContain('p9');
  });

  it('re-planning keeps played rounds and avoids their partnerships', () => {
    const first = planRounds(roster(8), [], 1, 2, { courts: 2, seed: 11 });
    const rest = planRounds(roster(8), first, 3, 3, { courts: 2, seed: 11 });
    expect(scheduleStats([...first, ...rest]).repeatPartners).toBe(0);
  });

  it('singles on a spare court instead of two byes', () => {
    const rounds = planRounds(roster(6), [], 1, 1, { courts: 2, seed: 2, allowSingles: true });
    expect(rounds[0].byes).toHaveLength(0);
    expect(rounds[0].games.map((g) => g.a.length).sort()).toEqual([1, 2]);
  });

  it('16 players, 4 courts, 5 rounds: zero repeat partners, few repeat opponents', () => {
    const rounds = planRounds(roster(16), [], 1, 5, { courts: 4, seed: 123 });
    const st = scheduleStats(rounds);
    expect(st.repeatPartners).toBe(0);
    expect(st.repeatOpponents).toBeLessThan(25);
  });
});
