export interface SetScore {
  us: number;
  them: number;
  us_tb?: number | null;
  them_tb?: number | null;
  mtb?: boolean;
}

/** Winner from set scores; null if undecided (fewer than 2 sets to one side). */
export function inferWinner(sets: SetScore[]): 'us' | 'them' | null {
  let us = 0;
  let them = 0;
  for (const s of sets) {
    if (s.us > s.them) us++;
    else if (s.them > s.us) them++;
  }
  if (us >= 2 && us > them) return 'us';
  if (them >= 2 && them > us) return 'them';
  return null;
}

export function formatSets(sets: SetScore[], perspective: 'us' | 'them' = 'us'): string {
  return sets
    .map((s) => {
      const [x, y] = perspective === 'us' ? [s.us, s.them] : [s.them, s.us];
      if (s.mtb) return `[${x}-${y}]`;
      const tb =
        s.us_tb != null && s.them_tb != null ? `(${Math.min(s.us_tb, s.them_tb)})` : '';
      return `${x}-${y}${tb}`;
    })
    .join(', ');
}

/** Parses "6-4 3-6 10-8" or "6-4, 7-6(5), [10-7]" into sets. A 3rd set ≥10 is a match tiebreak. */
export function parseScore(input: string): SetScore[] | null {
  const parts = input
    .replace(/[,;]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return [];
  const out: SetScore[] = [];
  for (const raw of parts) {
    const m = raw.match(/^\[?(\d{1,2})-(\d{1,2})\]?(?:\((\d{1,2})\))?$/);
    if (!m) return null;
    const us = Number(m[1]);
    const them = Number(m[2]);
    const s: SetScore = { us, them };
    if (raw.startsWith('[') || (out.length === 2 && Math.max(us, them) >= 10)) s.mtb = true;
    if (m[3] !== undefined) {
      const lost = Number(m[3]);
      const won = Math.max(7, lost + 2);
      if (us > them) {
        s.us_tb = won;
        s.them_tb = lost;
      } else {
        s.us_tb = lost;
        s.them_tb = won;
      }
    }
    out.push(s);
  }
  return out.length <= 3 ? out : null;
}
