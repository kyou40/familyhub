// What @AI can see of the family's plans (DEC-35): the family's events and the reminders
// the asking member may read, from the start of today for the next few weeks, as short
// plain items. Runtime-agnostic: the ai-reply function and Vitest.
import {
  addLocalDays,
  allDayOccurrencesBetween,
  eventRepeatToRule,
  localDaysBetween,
  occurrencesBetween,
  type EventRepeat,
  type RepeatRule,
} from '../recurrence.ts';
import { formatInTimeZone, fromZonedTime } from '../tz.ts';

export type AgendaEvent = {
  title: string;
  place: string;
  all_day: boolean;
  starts_at: string | null;
  start_date: string | null;
  end_date: string | null;
  repeat: EventRepeat;
  time_zone: string;
  everyone: boolean;
  /** Participant user ids. */
  participants: string[];
};

export type AgendaReminder = {
  title: string;
  starts_at: string;
  time_zone: string;
  repeat_rule: RepeatRule | null;
  end_date: string | null;
  for_user_id: string;
  created_by: string | null;
  alert_user_id: string | null;
  visibility: 'private' | 'everyone';
};

export type AgendaItem = {
  date: string;
  weekday: string;
  /** HH:MM in the family's time zone; null for all day. */
  time: string | null;
  /** Last day of an event over several days. */
  until?: string;
  kind: 'event' | 'reminder';
  title: string;
  place?: string;
  who?: string;
  /** A reminder repeating every day or every few days, listed once. */
  repeats?: string;
};

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const weekdayOf = (date: string) => WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()]!;

/** The same rule as public.can_read_reminder, for a given member (FR-036). */
export function reminderVisibleTo(r: AgendaReminder, userId: string): boolean {
  return r.for_user_id === userId || r.created_by === userId || r.alert_user_id === userId || r.visibility === 'everyone';
}

export function buildAgenda(a: {
  events: AgendaEvent[];
  reminders: AgendaReminder[];
  userId: string;
  now: Date;
  tz: string;
  days: number;
  /** User id → first name. */
  names: Record<string, string>;
  limit?: number;
}): AgendaItem[] {
  const today = formatInTimeZone(a.now, a.tz, 'yyyy-MM-dd');
  const end = addLocalDays(today, a.days);
  const from = fromZonedTime(`${today}T00:00:00`, a.tz).toISOString();
  const to = fromZonedTime(`${end}T00:00:00`, a.tz).toISOString();
  const at = (instant: string) => ({
    date: formatInTimeZone(new Date(instant), a.tz, 'yyyy-MM-dd'),
    time: formatInTimeZone(new Date(instant), a.tz, 'HH:mm'),
  });
  const items: AgendaItem[] = [];

  for (const e of a.events) {
    const who = e.everyone
      ? 'everyone'
      : e.participants.map((id) => a.names[id]).filter(Boolean).join(', ') || undefined;
    const base = { kind: 'event' as const, title: e.title, ...(e.place ? { place: e.place } : {}), ...(who ? { who } : {}) };
    if (e.all_day && e.start_date) {
      const span = localDaysBetween(e.start_date, e.end_date ?? e.start_date) + 1;
      const dates = allDayOccurrencesBetween({
        repeat: e.repeat,
        startDate: e.start_date,
        fromDate: addLocalDays(today, -(span - 1)),
        toDate: end,
      });
      for (const d of dates) {
        items.push({ date: d, weekday: weekdayOf(d), time: null, ...(span > 1 ? { until: addLocalDays(d, span - 1) } : {}), ...base });
      }
    } else if (!e.all_day && e.starts_at) {
      const rule = eventRepeatToRule(e.repeat);
      for (const instant of occurrencesBetween({ rule, startsAt: e.starts_at, timeZone: e.time_zone, endDate: null, from, to })) {
        const { date, time } = at(instant);
        items.push({ date, weekday: weekdayOf(date), time, ...base });
      }
    }
  }

  for (const r of a.reminders) {
    if (!reminderVisibleTo(r, a.userId)) continue;
    const who = a.names[r.for_user_id];
    const rule = r.repeat_rule;
    const often = rule?.type === 'daily' ? 'every day' : rule?.type === 'interval' ? `every ${rule.every_days} days` : null;
    const instants = occurrencesBetween({ rule, startsAt: r.starts_at, timeZone: r.time_zone, endDate: r.end_date, from, to });
    for (const instant of often ? instants.slice(0, 1) : instants) {
      const { date, time } = at(instant);
      items.push({ date, weekday: weekdayOf(date), time, kind: 'reminder', title: r.title, ...(who ? { who } : {}), ...(often ? { repeats: often } : {}) });
    }
  }

  items.sort(
    (x, y) =>
      x.date.localeCompare(y.date) || (x.time ?? '').localeCompare(y.time ?? '') || x.title.localeCompare(y.title),
  );
  return items.slice(0, a.limit ?? 60);
}
