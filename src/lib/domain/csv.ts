import Papa from 'papaparse';

export interface ScheduleRow {
  line: number;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  opponent: string;
  site: string | null;
  isHome: boolean | null;
}

export interface ScheduleParseResult {
  rows: ScheduleRow[];
  errors: { line: number; message: string }[];
}

const HEADER_ALIASES: Record<string, keyof Omit<ScheduleRow, 'line'>> = {
  date: 'date',
  'match date': 'date',
  day: 'date',
  time: 'time',
  'start time': 'time',
  'match time': 'time',
  opponent: 'opponent',
  'opponent team': 'opponent',
  vs: 'opponent',
  team: 'opponent',
  site: 'site',
  location: 'site',
  facility: 'site',
  venue: 'site',
  'home/away': 'isHome',
  home_away: 'isHome',
  ha: 'isHome',
  'h/a': 'isHome',
  home: 'isHome',
};

export function parseDate(s: string): string | null {
  const t = s.trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = t.match(/^(?:[A-Za-z]{3,9},?\s+)?(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (m) {
    let y = +m[3];
    if (y < 100) y += 2000;
    return iso(y, +m[1], +m[2]);
  }
  return null;
}

function iso(y: number, mo: number, d: number): string | null {
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCMonth() !== mo - 1) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function parseTime(s: string): string | null {
  const t = s.trim().toLowerCase().replace(/\s+/g, '');
  if (!t) return null;
  const m = t.match(/^(\d{1,2})(?::(\d{2}))?(am|pm|a|p)?$/);
  if (!m) return null;
  let h = +m[1];
  const mi = m[2] ? +m[2] : 0;
  const ap = m[3];
  if (ap) {
    if (h < 1 || h > 12) return null;
    if (ap.startsWith('p') && h !== 12) h += 12;
    if (ap.startsWith('a') && h === 12) h = 0;
  }
  if (h > 23 || mi > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
}

function parseHomeAway(s: string): boolean | null {
  const t = s.trim().toLowerCase();
  if (['h', 'home', 'yes', 'y', 'true'].includes(t)) return true;
  if (['a', 'away', 'no', 'n', 'false', '@'].includes(t)) return false;
  return null;
}

/**
 * Accepts a CSV with a header row. Required: date, opponent. Optional: time, site, home/away.
 * "@ Opponent" in the opponent column means away.
 */
export function parseScheduleCsv(text: string): ScheduleParseResult {
  const parsed = Papa.parse<Record<string, string>>(text.trim(), {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim().toLowerCase(),
  });
  const rows: ScheduleRow[] = [];
  const errors: { line: number; message: string }[] = [];
  const fields = parsed.meta.fields ?? [];
  const map = new Map<string, keyof Omit<ScheduleRow, 'line'>>();
  for (const f of fields) if (HEADER_ALIASES[f]) map.set(f, HEADER_ALIASES[f]);
  const mapped = new Set(map.values());
  if (!mapped.has('date') || !mapped.has('opponent')) {
    return { rows, errors: [{ line: 1, message: 'Header row needs at least "date" and "opponent" columns' }] };
  }

  parsed.data.forEach((rec, i) => {
    const line = i + 2;
    const v: Partial<Record<keyof Omit<ScheduleRow, 'line'>, string>> = {};
    for (const [f, k] of map) v[k] = (rec[f] ?? '').trim();
    const date = parseDate(v.date ?? '');
    if (!date) {
      errors.push({ line, message: `Can't read date "${v.date ?? ''}"` });
      return;
    }
    let time = '00:00';
    if (v.time) {
      const t = parseTime(v.time);
      if (!t) {
        errors.push({ line, message: `Can't read time "${v.time}"` });
        return;
      }
      time = t;
    }
    let opponent = v.opponent ?? '';
    let isHome = v.isHome ? parseHomeAway(v.isHome) : null;
    if (/^(@|at\s)/i.test(opponent)) {
      opponent = opponent.replace(/^(@|at)\s*/i, '');
      if (isHome === null) isHome = false;
    } else if (/^vs\.?\s/i.test(opponent)) {
      opponent = opponent.replace(/^vs\.?\s*/i, '');
      if (isHome === null) isHome = true;
    }
    if (!opponent) {
      errors.push({ line, message: 'Missing opponent' });
      return;
    }
    rows.push({ line, date, time, opponent, site: v.site || null, isHome });
  });
  return { rows, errors };
}
