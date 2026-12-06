import { describe, expect, it } from 'vitest';
import { parseScheduleCsv, parseTime, parseDate } from '../csv';
import { inferWinner, parseScore, formatSets } from '../score';
import { zonedToUtc, utcToZoned } from '../time';

describe('csv', () => {
  it('parses a schedule with aliases and @ for away', () => {
    const r = parseScheduleCsv(`Date,Time,Opponent,Location\n4/12/2026,6:30 PM,Riverside 3.5,Riverside Racquet\n2026-04-19,10am,@ Oak Hill,\nbad,1pm,X,`);
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0]).toMatchObject({ date: '2026-04-12', time: '18:30', opponent: 'Riverside 3.5', site: 'Riverside Racquet', isHome: null });
    expect(r.rows[1]).toMatchObject({ opponent: 'Oak Hill', isHome: false, time: '10:00' });
    expect(r.errors[0].line).toBe(4);
  });
  it('requires date and opponent headers', () => {
    expect(parseScheduleCsv('when,who\n1,2').errors).toHaveLength(1);
  });
  it('times and dates', () => {
    expect(parseTime('12:15am')).toBe('00:15');
    expect(parseTime('19:05')).toBe('19:05');
    expect(parseDate('Sat 4/5/26')).toBe('2026-04-05');
    expect(parseDate('2/30/2026')).toBeNull();
  });
});

describe('score', () => {
  it('parses and infers', () => {
    const sets = parseScore('6-4 3-6 10-8')!;
    expect(sets[2].mtb).toBe(true);
    expect(inferWinner(sets)).toBe('us');
    const tb = parseScore('7-6(5), 6-3')!;
    expect(tb[0]).toMatchObject({ us: 7, them: 6, us_tb: 7, them_tb: 5 });
    expect(formatSets(tb)).toBe('7-6(5), 6-3');
    expect(inferWinner(parseScore('6-4 4-6')!)).toBeNull();
    expect(parseScore('six-four')).toBeNull();
  });
});

describe('time', () => {
  it('round-trips Eastern wall time across DST', () => {
    expect(zonedToUtc('2026-07-01', '18:30', 'America/New_York').toISOString()).toBe('2026-07-01T22:30:00.000Z');
    expect(zonedToUtc('2026-01-10', '09:00', 'America/New_York').toISOString()).toBe('2026-01-10T14:00:00.000Z');
    expect(utcToZoned('2026-03-08T15:00:00Z', 'America/New_York')).toEqual({ date: '2026-03-08', time: '11:00' });
  });
});
