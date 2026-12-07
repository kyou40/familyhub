// Time-zone helpers on the browser's (and Deno's) own Intl, so the first screen does not
// load date-fns and date-fns-tz. They give the same results as date-fns-tz's functions of
// the same name for the patterns the app uses (tests/unit/shared/tz.test.ts checks this).

type Parts = { year: string; month: string; day: string; hour: string; minute: string; second: string };

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

/** The wall clock in a zone at one instant. */
function wallClock(ms: number, timeZone: string): Parts {
  const out = { year: '', month: '', day: '', hour: '', minute: '', second: '' } as Parts;
  for (const p of formatter(timeZone).formatToParts(new Date(ms))) {
    if (p.type in out) out[p.type as keyof Parts] = p.value;
  }
  out.year = out.year.padStart(4, '0');
  return out;
}

/** How far the zone's wall clock is ahead of UTC at one instant, in milliseconds. */
function offsetAt(ms: number, timeZone: string): number {
  const w = wallClock(ms, timeZone);
  const asUtc = Date.UTC(+w.year, +w.month - 1, +w.day, +w.hour, +w.minute, +w.second);
  return asUtc - (ms - (((ms % 1000) + 1000) % 1000));
}

const TOKEN = /'([^']*)'|yyyy|MM|dd|HH|mm|ss|[A-Za-z]/g;

/**
 * Formats an instant as wall-clock time in a zone. Supports yyyy, MM, dd, HH, mm, ss and
 * 'quoted' text; any other letter throws, so a new pattern is never printed wrong.
 */
export function formatInTimeZone(date: Date | string | number, timeZone: string, pattern: string): string {
  const w = wallClock(new Date(date).getTime(), timeZone);
  return pattern.replace(TOKEN, (token, quoted: string | undefined) => {
    if (quoted !== undefined) return quoted;
    switch (token) {
      case 'yyyy':
        return w.year;
      case 'MM':
        return w.month;
      case 'dd':
        return w.day;
      case 'HH':
        return w.hour;
      case 'mm':
        return w.minute;
      case 'ss':
        return w.second;
      default:
        throw new Error(`formatInTimeZone: unsupported pattern "${pattern}"`);
    }
  });
}

const WALL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

/**
 * The instant when a zone's wall clock shows this local time ("2026-12-07T08:00:00").
 * A time skipped or repeated by daylight saving resolves the way date-fns-tz does.
 */
export function fromZonedTime(wall: string, timeZone: string): Date {
  const m = WALL.exec(wall);
  if (!m) throw new Error(`fromZonedTime: expected yyyy-MM-ddTHH:mm[:ss], got "${wall}"`);
  const [, y, mo, d, h, mi, sec] = m.map((x) => Number(x ?? 0)) as [number, number, number, number, number, number, number];
  const local = Date.UTC(y, mo - 1, d, h, mi, sec);
  const first = offsetAt(local, timeZone);
  // Same correction as date-fns-tz: re-check the offset at the guessed instant.
  let guess = local - first;
  const second = offsetAt(guess, timeZone);
  let offset = first;
  if (second !== first) {
    guess -= second - first;
    const third = offsetAt(guess, timeZone);
    offset = second === third ? second : Math.max(second, third);
  }
  return new Date(local - offset);
}

/** A member's time zone when it is a real IANA zone, else Kuala Lumpur, where the family lives (review M2). */
export function zoneOr(tz: string | null | undefined, fallback = 'Asia/Kuala_Lumpur'): string {
  if (!tz) return fallback;
  try {
    formatter(tz);
    return tz;
  } catch {
    return fallback;
  }
}
