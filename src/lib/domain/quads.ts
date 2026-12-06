/**
 * Quads: four players, three games, everyone partners everyone once.
 * Slots A, B, C, D → AB v CD, AC v BD, AD v BC.
 */
export interface QuadGame {
  round: number;
  a: [string, string];
  b: [string, string];
}

export function quadsGames(ids: [string, string, string, string]): QuadGame[] {
  const [A, B, C, D] = ids;
  return [
    { round: 1, a: [A, B], b: [C, D] },
    { round: 2, a: [A, C], b: [B, D] },
    { round: 3, a: [A, D], b: [B, C] },
  ];
}

export interface ScoredGame {
  a: string[];
  b: string[];
  score_a: number | null;
  score_b: number | null;
}

export interface Standing {
  id: string;
  played: number;
  wins: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
}

/** Standings for any session: points = games (tennis) or points (pickleball) won. */
export function standings(games: ScoredGame[], ids?: string[]): Standing[] {
  const m = new Map<string, Standing>();
  const get = (id: string) => {
    if (!m.has(id)) m.set(id, { id, played: 0, wins: 0, losses: 0, pointsFor: 0, pointsAgainst: 0 });
    return m.get(id)!;
  };
  ids?.forEach(get);
  for (const g of games) {
    if (g.score_a === null || g.score_b === null) continue;
    for (const [side, us, them] of [
      [g.a, g.score_a, g.score_b],
      [g.b, g.score_b, g.score_a],
    ] as const) {
      for (const id of side) {
        const s = get(id);
        s.played++;
        s.pointsFor += us;
        s.pointsAgainst += them;
        if (us > them) s.wins++;
        else if (us < them) s.losses++;
      }
    }
  }
  return [...m.values()].sort(
    (x, y) => y.pointsFor - x.pointsFor || y.pointsFor - y.pointsAgainst - (x.pointsFor - x.pointsAgainst) || y.wins - x.wins,
  );
}
