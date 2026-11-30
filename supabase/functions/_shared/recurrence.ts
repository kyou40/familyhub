// Repeat rules for reminders and events (FR-038, FR-056). Runtime-agnostic:
// used by the browser (panel, dashboard, calendar), the Scheduler and tests.
import { z } from 'zod';
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';

export type RepeatRule =
  | { type: 'daily' }
  | { type: 'weekly'; days: number[] } // 0 = Sunday … 6 = Saturday; empty = the start's weekday
  | { type: 'monthly' }
  | { type: 'yearly' }
  | { type: 'interval'; every_days: number }; // 2..30

export type EventRepeat = 'none' | 'weekly' | 'monthly' | 'yearly';

/** The rule a member can choose for a reminder (weekly needs at least one day). */
export const repeatRuleSchema: z.ZodType<RepeatRule> = z.discriminatedUnion('type', [
  z.object({ type: z.literal('daily') }),
  z.object({
    type: z.literal('weekly'),
    days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  }),
  z.object({ type: z.literal('monthly') }),
  z.object({ type: z.literal('yearly') }),
  z.object({ type: z.literal('interval'), every_days: z.number().int().min(2).max(30) }),
]);

export function eventRepeatToRule(r: EventRepeat): RepeatRule | null {
  switch (r) {
    case 'none':
      return null;
    case 'weekly':
      return { type: 'weekly', days: [] };
    case 'monthly':
      return { type: 'monthly' };
    case 'yearly':
      return { type: 'yearly' };
  }
}

// ---------------------------------------------------------------------------
// Plain-date helpers (YYYY-MM-DD), computed in UTC so no local zone leaks in.

const MAX_ITERATIONS = 1000;

function parts(date: string): [number, number, number] {
  const [y, m, d] = date.split('-').map(Number);
  return [y!, m!, d!];
}

function ymd(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function addDays(date: string, n: number): string {
  const [y, m, d] = parts(date);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = parts(a);
  const [by, bm, bd] = parts(b);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function weekday(date: string): number {
  const [y, m, d] = parts(date);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function maxDate(a: string, b: string): string {
  return a > b ? a : b;
}

/**
 * Candidate local dates for a rule anchored at startDate, covering [lo, hi]
 * (inclusive, local dates). Monthly and yearly dates are computed from the
 * anchor day each period and clamped to the month's last day, so they never drift.
 */
function candidateDates(
  rule: RepeatRule | null,
  startDate: string,
  lo: string,
  hi: string,
): string[] {
  const out: string[] = [];
  if (hi < startDate) return out;
  if (!rule) return startDate >= lo && startDate <= hi ? [startDate] : [];

  const [sy, sm, sd] = parts(startDate);
  const first = maxDate(startDate, lo);

  switch (rule.type) {
    case 'daily':
    case 'weekly': {
      const days = rule.type === 'weekly' && rule.days.length > 0 ? rule.days : null;
      const startWeekday = weekday(startDate);
      let cur = first;
      for (let i = 0; cur <= hi && i < MAX_ITERATIONS; i++, cur = addDays(cur, 1)) {
        if (rule.type === 'daily') out.push(cur);
        else if (days ? days.includes(weekday(cur)) : weekday(cur) === startWeekday) out.push(cur);
      }
      return out;
    }
    case 'interval': {
      const step = rule.every_days;
      const k0 = Math.max(0, Math.floor(daysBetween(startDate, first) / step));
      let cur = addDays(startDate, k0 * step);
      for (let i = 0; cur <= hi && i < MAX_ITERATIONS; i++, cur = addDays(cur, step)) {
        if (cur >= first) out.push(cur);
      }
      return out;
    }
    case 'monthly': {
      const [fy, fm] = parts(first);
      let monthIndex = Math.max((fy - sy) * 12 + (fm - sm), 0) - 1; // one month of slack
      for (let i = 0; i < MAX_ITERATIONS; i++, monthIndex++) {
        if (monthIndex < 0) continue;
        const y = sy + Math.floor((sm - 1 + monthIndex) / 12);
        const m = ((sm - 1 + monthIndex) % 12) + 1;
        const date = ymd(y, m, Math.min(sd, daysInMonth(y, m)));
        if (date > hi) break;
        if (date >= first) out.push(date);
      }
      return out;
    }
    case 'yearly': {
      const [fy] = parts(first);
      for (let y = Math.max(sy, fy - 1), i = 0; i < MAX_ITERATIONS; y++, i++) {
        const date = ymd(y, sm, Math.min(sd, daysInMonth(y, sm)));
        if (date > hi) break;
        if (date >= first) out.push(date);
      }
      return out;
    }
  }
}

/** Occurrence instants in [from, to), as ISO UTC strings, on the wall clock of `timeZone`. */
export function occurrencesBetween(a: {
  rule: RepeatRule | null;
  startsAt: string;
  timeZone: string;
  endDate: string | null;
  from: string;
  to: string;
}): string[] {
  const start = new Date(a.startsAt);
  const from = new Date(a.from);
  const to = new Date(a.to);
  if (!(to > from)) return [];

  const startDate = formatInTimeZone(start, a.timeZone, 'yyyy-MM-dd');
  const wallTime = formatInTimeZone(start, a.timeZone, 'HH:mm:ss');
  // Local dates that can hold an instant in the window, with a day of slack each side.
  const lo = addDays(formatInTimeZone(from, a.timeZone, 'yyyy-MM-dd'), -1);
  let hi = addDays(formatInTimeZone(to, a.timeZone, 'yyyy-MM-dd'), 1);
  if (a.endDate && a.endDate < hi) hi = a.endDate;

  const result: string[] = [];
  for (const date of candidateDates(a.rule, startDate, lo, hi)) {
    const instant = fromZonedTime(`${date}T${wallTime}`, a.timeZone);
    if (instant >= start && instant >= from && instant < to) result.push(instant.toISOString());
  }
  return result;
}

/** All-day occurrence dates in [fromDate, toDate), as YYYY-MM-DD. */
export function allDayOccurrencesBetween(a: {
  repeat: EventRepeat;
  startDate: string;
  fromDate: string;
  toDate: string;
}): string[] {
  if (!(a.toDate > a.fromDate)) return [];
  return candidateDates(
    eventRepeatToRule(a.repeat),
    a.startDate,
    a.fromDate,
    addDays(a.toDate, -1),
  );
}

export { addDays as addLocalDays, daysBetween as localDaysBetween };
