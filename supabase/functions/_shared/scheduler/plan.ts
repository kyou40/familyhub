// What the Scheduler must create in a time window (FR-039, FR-042, event reminders).
// Pure and runtime-agnostic; idempotency comes from the database's unique keys.
import { fromZonedTime } from 'date-fns-tz';
import {
  addLocalDays,
  allDayOccurrencesBetween,
  eventRepeatToRule,
  occurrencesBetween,
  type EventRepeat,
  type RepeatRule,
} from '../recurrence.ts';

export type SchedReminder = {
  id: string;
  for_user_id: string;
  starts_at: string;
  time_zone: string;
  repeat_rule: RepeatRule | null;
  end_date: string | null;
  alert_scope: 'none' | 'member' | 'everyone';
  alert_user_id: string | null;
};

export type SchedEvent = {
  id: string;
  all_day: boolean;
  starts_at: string | null;
  start_date: string | null;
  repeat: EventRepeat;
  reminder_minutes: number | null;
  time_zone: string;
  created_at: string;
};

export function planDueOccurrences(
  rs: SchedReminder[],
  windowStart: string,
  windowEnd: string,
): { reminder_id: string; scheduled_for: string }[] {
  return rs.flatMap((r) =>
    occurrencesBetween({
      rule: r.repeat_rule,
      startsAt: r.starts_at,
      timeZone: r.time_zone,
      endDate: r.end_date,
      from: windowStart,
      to: windowEnd,
    }).map((scheduled_for) => ({ reminder_id: r.id, scheduled_for })),
  );
}

const shift = (iso: string, minutes: number) => new Date(Date.parse(iso) + minutes * 60_000).toISOString();

/** Occurrences whose reminder time (start minus reminder_minutes) falls in the window. */
export function planEventReminders(
  es: SchedEvent[],
  windowStart: string,
  windowEnd: string,
): { event_id: string; occurrence_start: string; remind_at: string }[] {
  const out: { event_id: string; occurrence_start: string; remind_at: string }[] = [];
  for (const e of es) {
    if (!e.reminder_minutes) continue;
    const from = shift(windowStart, e.reminder_minutes);
    const to = shift(windowEnd, e.reminder_minutes);
    let starts: string[];
    if (e.all_day && e.start_date) {
      // All-day events start at local midnight in the event's time zone.
      const fromDate = addLocalDays(from.slice(0, 10), -1);
      const toDate = addLocalDays(to.slice(0, 10), 2);
      starts = allDayOccurrencesBetween({ repeat: e.repeat, startDate: e.start_date, fromDate, toDate })
        .map((d) => fromZonedTime(`${d}T00:00:00`, e.time_zone).toISOString())
        .filter((s) => s >= from && s < to);
    } else if (e.starts_at) {
      starts = occurrencesBetween({
        rule: eventRepeatToRule(e.repeat),
        startsAt: e.starts_at,
        timeZone: e.time_zone,
        endDate: null,
        from,
        to,
      });
    } else {
      starts = [];
    }
    for (const occurrence_start of starts) {
      const remind_at = shift(occurrence_start, -e.reminder_minutes);
      if (remind_at < new Date(e.created_at).toISOString()) continue;
      out.push({ event_id: e.id, occurrence_start, remind_at });
    }
  }
  return out;
}

/** Who hears about a missed occurrence (FR-037, FR-042). */
export function missedRecipients(r: SchedReminder, readers: string[]): string[] {
  if (r.alert_scope === 'member') return r.alert_user_id ? [r.alert_user_id] : [];
  if (r.alert_scope === 'everyone') return readers.filter((u) => u !== r.for_user_id);
  return [];
}
