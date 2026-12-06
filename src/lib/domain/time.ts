/** League times are local wall-clock times. Everything is stored as timestamptz and shown in APP_TZ. */
export const APP_TZ = process.env.NEXT_PUBLIC_APP_TZ || 'America/New_York';

function tzOffsetMs(utcMs: number, tz: string): number {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts = Object.fromEntries(dtf.formatToParts(new Date(utcMs)).map((p) => [p.type, p.value]));
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return asUtc - utcMs;
}

/** "2026-04-12" + "18:30" in tz → UTC Date. */
export function zonedToUtc(date: string, time: string, tz = APP_TZ): Date {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = (time || '00:00').split(':').map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  let utc = guess - tzOffsetMs(guess, tz);
  // Second pass fixes DST boundaries.
  utc = guess - tzOffsetMs(utc, tz);
  return new Date(utc);
}

/** UTC → { date: YYYY-MM-DD, time: HH:mm } in tz (for form defaults). */
export function utcToZoned(d: Date | string, tz = APP_TZ): { date: string; time: string } {
  const dt = typeof d === 'string' ? new Date(d) : d;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
      .formatToParts(dt)
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

export function fmtDateTime(d: Date | string, tz = APP_TZ): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(typeof d === 'string' ? new Date(d) : d);
}

export function fmtDate(d: Date | string, tz = APP_TZ): string {
  const dt = typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T12:00:00Z`) : new Date(d);
  return new Intl.DateTimeFormat('en-US', { timeZone: tz, month: 'short', day: 'numeric', year: 'numeric' }).format(dt);
}

export function todayInTz(tz = APP_TZ): string {
  return utcToZoned(new Date(), tz).date;
}

/** ISO timestamp `hours` before now (server-side query bounds). */
export function hoursAgoIso(hours: number): string {
  return new Date(Date.now() - hours * 3600e3).toISOString();
}
