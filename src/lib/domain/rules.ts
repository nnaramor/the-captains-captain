/**
 * League rules for lineup validation. Parameters live on the team (editable), defaulted here
 * from league type + level, because sections and districts differ in the details.
 */

export type LeagueType = 'adult' | 'mixed' | 'combo' | 'tri_level' | 'singles' | 'doubles' | 'other';
export type GenderRule = 'men' | 'women' | 'mixed' | 'open';
export type Gender = 'M' | 'F' | 'X';
export type LineKind = 'singles' | 'doubles';

export interface TeamRules {
  league_type: LeagueType;
  level: number;
  gender_rule: GenderRule;
  singles_lines: number;
  doubles_lines: number;
  combined_limit: number | null;
  individual_max: number | null;
  partner_gap_max: number | null;
}

export const LEAGUE_LABEL: Record<LeagueType, string> = {
  adult: 'Adult',
  mixed: 'Mixed',
  combo: 'Combo',
  tri_level: 'Tri-Level',
  singles: 'Singles',
  doubles: 'Doubles',
  other: 'Other',
};

/** Defaults by league type. `level` is the team's level: 3.5 for adult, 7.0 for mixed/combo. */
export function defaultRulesFor(
  league_type: LeagueType,
  level: number,
  gender_rule: GenderRule = 'open',
): TeamRules {
  const half = Math.round((level / 2 + 0.5) * 10) / 10;
  switch (league_type) {
    case 'mixed':
      return { league_type, level, gender_rule: 'mixed', singles_lines: 0, doubles_lines: 3, combined_limit: level, individual_max: half, partner_gap_max: null };
    case 'combo':
      return { league_type, level, gender_rule, singles_lines: 0, doubles_lines: 3, combined_limit: level, individual_max: half, partner_gap_max: 1.0 };
    case 'tri_level':
      return { league_type, level, gender_rule, singles_lines: 0, doubles_lines: 3, combined_limit: null, individual_max: null, partner_gap_max: null };
    case 'singles':
      return { league_type, level, gender_rule, singles_lines: 3, doubles_lines: 0, combined_limit: null, individual_max: level, partner_gap_max: null };
    case 'doubles':
      return { league_type, level, gender_rule, singles_lines: 0, doubles_lines: 3, combined_limit: null, individual_max: level, partner_gap_max: null };
    case 'adult':
      return { league_type, level, gender_rule, singles_lines: 2, doubles_lines: 3, combined_limit: null, individual_max: level, partner_gap_max: null };
    default:
      return { league_type, level, gender_rule, singles_lines: 2, doubles_lines: 3, combined_limit: null, individual_max: null, partner_gap_max: null };
  }
}

export interface LineupPlayer {
  id: string;
  name: string;
  gender: Gender;
  ntrp: number | null;
  ntrpOfficial: boolean;
  onRoster: boolean;
  availability: 'yes' | 'no' | 'maybe' | null;
}

export interface LineupLine {
  key: string; // e.g. "doubles-1"
  kind: LineKind;
  lineNumber: number;
  playerIds: (string | null)[]; // length 1 for singles, 2 for doubles
}

export type Severity = 'error' | 'warning';
export interface Issue {
  severity: Severity;
  code: string;
  message: string;
  personId?: string;
}

export interface LineResult {
  key: string;
  combined: number | null;
  issues: Issue[];
}

export interface LineupResult {
  lines: LineResult[];
  global: Issue[];
  errorCount: number;
  warningCount: number;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

export function validateLineup(
  rules: TeamRules,
  lines: LineupLine[],
  players: Record<string, LineupPlayer>,
): LineupResult {
  const global: Issue[] = [];
  const seen = new Map<string, string>();

  const lineResults: LineResult[] = lines.map((line) => {
    const issues: Issue[] = [];
    const want = line.kind === 'singles' ? 1 : 2;
    const ids = line.playerIds.slice(0, want);
    const present = ids.filter((x): x is string => !!x);
    const ps = present.map((id) => players[id]).filter(Boolean);

    if (present.length < want) {
      issues.push({ severity: 'warning', code: 'incomplete', message: 'Line not filled' });
    }

    for (const id of present) {
      const p = players[id];
      if (!p) {
        issues.push({ severity: 'error', code: 'unknown_player', message: 'Unknown player', personId: id });
        continue;
      }
      if (seen.has(id)) {
        issues.push({ severity: 'error', code: 'duplicate', message: `${p.name} is already on ${seen.get(id)}`, personId: id });
      } else {
        seen.set(id, lineLabel(line));
      }
      if (!p.onRoster) {
        issues.push({ severity: 'error', code: 'not_rostered', message: `${p.name} is not on this roster`, personId: id });
      }
      if (p.availability === 'no') {
        issues.push({ severity: 'warning', code: 'unavailable', message: `${p.name} said they're unavailable`, personId: id });
      } else if (p.availability === 'maybe') {
        issues.push({ severity: 'warning', code: 'maybe', message: `${p.name} is a maybe`, personId: id });
      } else if (p.availability === null) {
        issues.push({ severity: 'warning', code: 'no_response', message: `${p.name} hasn't responded`, personId: id });
      }
      if (p.ntrp === null) {
        if (rules.individual_max !== null || rules.combined_limit !== null) {
          issues.push({ severity: 'warning', code: 'no_rating', message: `${p.name} has no NTRP on file — can't verify`, personId: id });
        }
      } else {
        if (rules.individual_max !== null && p.ntrp > rules.individual_max + 1e-9) {
          issues.push({
            severity: 'error',
            code: 'over_individual',
            message: `${p.name} (${p.ntrp.toFixed(1)}) is above the ${rules.individual_max.toFixed(1)} individual max`,
            personId: id,
          });
        }
        if (!p.ntrpOfficial) {
          issues.push({ severity: 'warning', code: 'unofficial_rating', message: `${p.name}'s rating is a manual entry`, personId: id });
        }
      }
      // Gender rules for single-gender leagues.
      if (rules.gender_rule === 'men' && p.gender === 'F') {
        issues.push({ severity: 'error', code: 'gender', message: `${p.name}: men's team`, personId: id });
      }
      if (rules.gender_rule === 'women' && p.gender === 'M') {
        issues.push({ severity: 'error', code: 'gender', message: `${p.name}: women's team`, personId: id });
      }
    }

    let combined: number | null = null;
    if (line.kind === 'doubles' && ps.length === 2) {
      const [a, b] = ps;
      if (rules.gender_rule === 'mixed' || rules.league_type === 'mixed') {
        const gs = [a.gender, b.gender].sort().join('');
        if (gs !== 'FM') {
          issues.push({
            severity: a.gender === 'X' || b.gender === 'X' ? 'warning' : 'error',
            code: 'mixed_gender',
            message: a.gender === 'X' || b.gender === 'X' ? 'Gender not set for a player — mixed lines need one man and one woman' : 'Mixed lines need one man and one woman',
          });
        }
      }
      if (a.ntrp !== null && b.ntrp !== null) {
        combined = r1(a.ntrp + b.ntrp);
        if (rules.combined_limit !== null && combined > rules.combined_limit + 1e-9) {
          issues.push({
            severity: 'error',
            code: 'over_combined',
            message: `Combined ${combined.toFixed(1)} exceeds ${rules.combined_limit.toFixed(1)}`,
          });
        }
        if (rules.partner_gap_max !== null && Math.abs(a.ntrp - b.ntrp) > rules.partner_gap_max + 1e-9) {
          issues.push({
            severity: 'error',
            code: 'partner_gap',
            message: `Partners differ by ${r1(Math.abs(a.ntrp - b.ntrp)).toFixed(1)} (max ${rules.partner_gap_max.toFixed(1)})`,
          });
        }
      }
    }
    return { key: line.key, combined, issues };
  });

  const all = [...global, ...lineResults.flatMap((l) => l.issues)];
  return {
    lines: lineResults,
    global,
    errorCount: all.filter((i) => i.severity === 'error').length,
    warningCount: all.filter((i) => i.severity === 'warning').length,
  };
}

export function lineLabel(l: { kind: LineKind; lineNumber: number }): string {
  return `${l.kind === 'singles' ? 'S' : 'D'}${l.lineNumber}`;
}

export function lineKey(kind: LineKind, n: number) {
  return `${kind}-${n}`;
}
