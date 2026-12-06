export const RATING_SOURCES = [
  'USTA_NTRP_YE',
  'USTA_SELF',
  'TENNISRECORD_EST',
  'UTR_SINGLES',
  'UTR_DOUBLES',
  'UTR_P',
  'WTN',
  'MANUAL',
] as const;
export type RatingSource = (typeof RATING_SOURCES)[number];

export const RATING_SOURCE_LABEL: Record<RatingSource, string> = {
  USTA_NTRP_YE: 'NTRP (year-end)',
  USTA_SELF: 'NTRP (self-rated)',
  TENNISRECORD_EST: 'TennisRecord est.',
  UTR_SINGLES: 'UTR singles',
  UTR_DOUBLES: 'UTR doubles',
  UTR_P: 'UTR-P (pickleball)',
  WTN: 'WTN',
  MANUAL: 'Manual',
};

export interface RatingSnapshot {
  source: RatingSource;
  value: number;
  as_of: string; // YYYY-MM-DD
  created_at?: string;
}

/** Order of precedence for league eligibility. Estimates (TennisRecord, UTR, WTN) never count. */
const ELIGIBILITY_ORDER: RatingSource[] = ['USTA_NTRP_YE', 'USTA_SELF', 'MANUAL'];

export interface EffectiveRating {
  value: number;
  source: RatingSource;
  as_of: string;
  official: boolean;
}

function newest(snaps: RatingSnapshot[]): RatingSnapshot | undefined {
  return [...snaps].sort(
    (a, b) => b.as_of.localeCompare(a.as_of) || (b.created_at ?? '').localeCompare(a.created_at ?? ''),
  )[0];
}

/** The NTRP used to validate lineups: latest year-end, else latest self-rate, else latest manual. */
export function effectiveNtrp(snaps: RatingSnapshot[]): EffectiveRating | null {
  for (const source of ELIGIBILITY_ORDER) {
    const s = newest(snaps.filter((x) => x.source === source));
    if (s) return { value: Number(s.value), source, as_of: s.as_of, official: source !== 'MANUAL' };
  }
  return null;
}

export function latestBySource(snaps: RatingSnapshot[]): Partial<Record<RatingSource, RatingSnapshot>> {
  const out: Partial<Record<RatingSource, RatingSnapshot>> = {};
  for (const source of RATING_SOURCES) {
    const s = newest(snaps.filter((x) => x.source === source));
    if (s) out[source] = s;
  }
  return out;
}

/** Number used for balancing casual play: NTRP, then TennisRecord estimate, then manual; UTR-P for pickleball. */
export function playRating(snaps: RatingSnapshot[], sport: 'tennis' | 'pickleball'): number | null {
  const order: RatingSource[] =
    sport === 'pickleball'
      ? ['UTR_P', 'MANUAL', 'TENNISRECORD_EST', 'USTA_NTRP_YE', 'USTA_SELF']
      : ['TENNISRECORD_EST', 'USTA_NTRP_YE', 'USTA_SELF', 'MANUAL'];
  for (const source of order) {
    const s = newest(snaps.filter((x) => x.source === source));
    if (s) return Number(s.value);
  }
  return null;
}

export function fmtRating(v: number | null | undefined, digits = 2): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  const n = Number(v);
  // NTRP-style values print as 3.5; dynamic ones keep precision.
  return Number.isInteger(n * 2) ? n.toFixed(1) : n.toFixed(digits);
}
