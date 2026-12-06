import { describe, expect, it } from 'vitest';
import { effectiveNtrp, playRating } from '../ratings';

describe('effectiveNtrp', () => {
  it('prefers the newest year-end rating over a newer self-rate', () => {
    const r = effectiveNtrp([
      { source: 'USTA_NTRP_YE', value: 3.0, as_of: '2024-12-01' },
      { source: 'USTA_NTRP_YE', value: 3.5, as_of: '2025-12-01' },
      { source: 'USTA_SELF', value: 4.0, as_of: '2026-03-01' },
      { source: 'TENNISRECORD_EST', value: 3.71, as_of: '2026-05-01' },
    ]);
    expect(r).toMatchObject({ value: 3.5, source: 'USTA_NTRP_YE', official: true });
  });
  it('never uses estimates; manual is unofficial', () => {
    expect(effectiveNtrp([{ source: 'TENNISRECORD_EST', value: 3.4, as_of: '2026-01-01' }])).toBeNull();
    expect(effectiveNtrp([{ source: 'MANUAL', value: 3.5, as_of: '2026-01-01' }])?.official).toBe(false);
  });
  it('play rating prefers dynamic estimates for tennis and UTR-P for pickleball', () => {
    const snaps = [
      { source: 'USTA_NTRP_YE' as const, value: 3.5, as_of: '2025-12-01' },
      { source: 'TENNISRECORD_EST' as const, value: 3.62, as_of: '2026-05-01' },
      { source: 'UTR_P' as const, value: 4.1, as_of: '2026-05-01' },
    ];
    expect(playRating(snaps, 'tennis')).toBe(3.62);
    expect(playRating(snaps, 'pickleball')).toBe(4.1);
  });
});
