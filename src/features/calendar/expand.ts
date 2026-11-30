import { fromZonedTime } from 'date-fns-tz';
import {
  addLocalDays,
  allDayOccurrencesBetween,
  eventRepeatToRule,
  localDaysBetween,
  occurrencesBetween,
  type EventRepeat,
} from '@shared/recurrence';

export type Category = 'medical' | 'family' | 'work_school' | 'birthday' | 'other';

export type EventRow = {
  id: string;
  family_id: string;
  title: string;
  description: string;
  place: string;
  all_day: boolean;
  starts_at: string | null;
  ends_at: string | null;
  start_date: string | null;
  end_date: string | null;
  category: Category;
  repeat: EventRepeat;
  reminder_minutes: 15 | 60 | 1440 | null;
  everyone: boolean;
  source: 'manual' | 'ai_quick_add' | 'ai_suggestion';
  created_by: string | null;
  time_zone: string;
  created_at: string;
  updated_at: string;
  event_participants: { user_id: string }[];
};

/** One occurrence on screen. All-day starts/ends are dates; `end` is exclusive. */
export type EventInstance = {
  key: string;
  eventId: string;
  title: string;
  category: Category;
  allDay: boolean;
  start: string;
  end: string | null;
  event: EventRow;
};

/** Occurrences of each event inside [from, to) local dates in the viewer's time zone (FR-056). */
export function expandEvents(
  events: EventRow[],
  range: { from: string; to: string },
  tz: string,
): EventInstance[] {
  const out: EventInstance[] = [];
  const fromInstant = fromZonedTime(`${range.from}T00:00:00`, tz).toISOString();
  const toInstant = fromZonedTime(`${range.to}T00:00:00`, tz).toISOString();

  for (const e of events) {
    if (e.all_day && e.start_date) {
      const span = localDaysBetween(e.start_date, e.end_date ?? e.start_date) + 1;
      // Start the search early so a multi-day event begun before the range still shows.
      const dates = allDayOccurrencesBetween({
        repeat: e.repeat,
        startDate: e.start_date,
        fromDate: addLocalDays(range.from, -(span - 1)),
        toDate: range.to,
      });
      for (const d of dates) {
        out.push({
          key: `${e.id}:${d}`,
          eventId: e.id,
          title: e.title,
          category: e.category,
          allDay: true,
          start: d,
          end: addLocalDays(d, span),
          event: e,
        });
      }
    } else if (!e.all_day && e.starts_at) {
      const length = e.ends_at
        ? new Date(e.ends_at).getTime() - new Date(e.starts_at).getTime()
        : null;
      const starts = occurrencesBetween({
        rule: eventRepeatToRule(e.repeat),
        startsAt: e.starts_at,
        timeZone: e.time_zone,
        endDate: null,
        from: fromInstant,
        to: toInstant,
      });
      for (const s of starts) {
        out.push({
          key: `${e.id}:${s}`,
          eventId: e.id,
          title: e.title,
          category: e.category,
          allDay: false,
          start: s,
          end: length === null ? null : new Date(new Date(s).getTime() + length).toISOString(),
          event: e,
        });
      }
    }
  }

  // All-day items first within a day, then by time.
  const sortKey = (i: EventInstance) => (i.allDay ? `${i.start}T00:00:00.000Z#0` : `${i.start}#1`);
  return out.sort((a, b) => (sortKey(a) < sortKey(b) ? -1 : sortKey(a) > sortKey(b) ? 1 : 0));
}
