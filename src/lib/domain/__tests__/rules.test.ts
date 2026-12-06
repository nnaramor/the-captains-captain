import { describe, expect, it } from 'vitest';
import { defaultRulesFor, validateLineup, type LineupPlayer } from '../rules';

const P = (id: string, gender: 'M' | 'F' | 'X', ntrp: number | null, extra: Partial<LineupPlayer> = {}): LineupPlayer => ({
  id, name: id, gender, ntrp, ntrpOfficial: true, onRoster: true, availability: 'yes', ...extra,
});

describe('defaultRulesFor', () => {
  it('mixed 7.0: combined 7.0, individual max 4.0, three doubles lines', () => {
    const r = defaultRulesFor('mixed', 7.0);
    expect(r).toMatchObject({ combined_limit: 7, individual_max: 4, singles_lines: 0, doubles_lines: 3, gender_rule: 'mixed' });
  });
  it('combo 7.0 has a 1.0 partner-gap rule by default', () => {
    expect(defaultRulesFor('combo', 7.0).partner_gap_max).toBe(1);
  });
  it('adult 3.5 caps individuals at 3.5', () => {
    expect(defaultRulesFor('adult', 3.5, 'men')).toMatchObject({ individual_max: 3.5, combined_limit: null, singles_lines: 2 });
  });
});

describe('validateLineup', () => {
  const players = {
    m35: P('m35', 'M', 3.5), m40: P('m40', 'M', 4.0), m30: P('m30', 'M', 3.0),
    f35: P('f35', 'F', 3.5), f30: P('f30', 'F', 3.0), f40: P('f40', 'F', 4.0), f45: P('f45', 'F', 4.5),
    out: P('out', 'M', 3.0, { onRoster: false }), no: P('no', 'F', 3.0, { availability: 'no' }),
  };
  const mixed = defaultRulesFor('mixed', 7.0);
  const line = (n: number, ids: (string | null)[]) => ({ key: `doubles-${n}`, kind: 'doubles' as const, lineNumber: n, playerIds: ids });

  it('accepts a legal mixed 7.0 lineup', () => {
    const r = validateLineup(mixed, [line(1, ['m35', 'f35']), line(2, ['m40', 'f30'])], players);
    expect(r.errorCount).toBe(0);
    expect(r.lines[0].combined).toBe(7);
  });

  it('flags combined over the limit', () => {
    const r = validateLineup(mixed, [line(1, ['m40', 'f35'])], players);
    expect(r.lines[0].issues.map((i) => i.code)).toContain('over_combined');
  });

  it('flags two men on a mixed line', () => {
    const r = validateLineup(mixed, [line(1, ['m35', 'm30'])], players);
    expect(r.lines[0].issues.find((i) => i.code === 'mixed_gender')?.severity).toBe('error');
  });

  it('flags a player above the individual max even if the sum fits', () => {
    const r = validateLineup(mixed, [line(1, ['m30', 'f45'])], players);
    const codes = r.lines[0].issues.map((i) => i.code);
    expect(codes).toContain('over_individual');
    expect(codes).toContain('over_combined');
  });

  it('flags the same player on two lines', () => {
    const r = validateLineup(mixed, [line(1, ['m35', 'f35']), line(2, ['m35', 'f30'])], players);
    expect(r.lines[1].issues.map((i) => i.code)).toContain('duplicate');
  });

  it('combo partner gap', () => {
    const combo = defaultRulesFor('combo', 7.5);
    const r = validateLineup(combo, [line(1, ['m30', 'f45'])], players);
    expect(r.lines[0].issues.map((i) => i.code)).toContain('partner_gap');
  });

  it('roster and availability', () => {
    const r = validateLineup(mixed, [line(1, ['out', 'no'])], players);
    const issues = r.lines[0].issues;
    expect(issues.find((i) => i.code === 'not_rostered')?.severity).toBe('error');
    expect(issues.find((i) => i.code === 'unavailable')?.severity).toBe('warning');
  });

  it('adult men 3.5: a woman and a 4.0 are both errors', () => {
    const adult = defaultRulesFor('adult', 3.5, 'men');
    const r = validateLineup(adult, [{ key: 'singles-1', kind: 'singles', lineNumber: 1, playerIds: ['m40'] }, { key: 'singles-2', kind: 'singles', lineNumber: 2, playerIds: ['f30'] }], players);
    expect(r.lines[0].issues.map((i) => i.code)).toContain('over_individual');
    expect(r.lines[1].issues.map((i) => i.code)).toContain('gender');
  });

  it('missing rating is a warning, incomplete line is a warning', () => {
    const r = validateLineup(mixed, [line(1, ['x', null])], { x: P('x', 'M', null) });
    expect(r.errorCount).toBe(0);
    expect(r.lines[0].issues.map((i) => i.code)).toEqual(expect.arrayContaining(['incomplete', 'no_rating']));
  });
});
