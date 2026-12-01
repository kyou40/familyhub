// The Dashboard (FR-050): Today and Next 7 days list events and reminders together in
// time order (all-day events first within a day), then the reminder tabs Mine, Set by
// me for others, Family and History, and the Done section (FR-048).
import { formatInTimeZone } from 'date-fns-tz';
import { addLocalDays } from '@shared/recurrence';
import { expandEvents, type EventInstance, type EventRow } from '@/features/calendar/expand';
import {
  indexLogs,
  logKey,
  occurrencesOf,
  startOfLocalDay,
  toItem,
  type LogRow,
  type ReminderItem,
  type ReminderRow,
} from '@/features/reminders/selectors';

export type DashItem = ({ kind: 'event' } & EventInstance) | ({ kind: 'reminder' } & ReminderItem);

export type Dashboard = {
  today: DashItem[];
  next7: DashItem[];
  tabs: { mine: ReminderItem[]; setByMe: ReminderItem[]; family: ReminderItem[]; history: ReminderItem[] };
  done: ReminderItem[];
};

/** Sort key: local day, then all-day first, then the time. */
function sortKey(i: DashItem, tz: string): string {
  if (i.kind === 'event' && i.allDay) return `${i.start}|0|`;
  const at = i.kind === 'event' ? i.start : i.at;
  return `${formatInTimeZone(new Date(at), tz, 'yyyy-MM-dd')}|1|${new Date(at).toISOString()}`;
}

export function buildDashboard(a: {
  reminders: ReminderRow[];
  logs: LogRow[];
  events: EventRow[];
  meId: string;
  now: string;
  tz: string;
}): Dashboard {
  const now = Date.parse(a.now);
  const today = formatInTimeZone(new Date(a.now), a.tz, 'yyyy-MM-dd');
  const tomorrow = addLocalDays(today, 1);
  const weekEnd = addLocalDays(today, 8);
  const at = (d: string) => startOfLocalDay(d, a.tz);
  const logs = indexLogs(a.logs);
  const item = (r: ReminderRow, when: string) => toItem(r, when, logs.get(logKey(r.id, when)), now);
  const byKey = (x: DashItem, y: DashItem) => sortKey(x, a.tz).localeCompare(sortKey(y, a.tz));

  const remindersIn = (from: string, to: string): DashItem[] =>
    a.reminders.flatMap((r) => occurrencesOf(r, at(from), at(to)).map((w) => ({ kind: 'reminder' as const, ...item(r, w) })));
  const eventsIn = (from: string, to: string): DashItem[] =>
    expandEvents(a.events, { from, to }, a.tz).map((e) => ({ kind: 'event' as const, ...e }));

  // Today's or the next occurrence within a week, one per reminder, for the tabs.
  const nextOf = (r: ReminderRow): ReminderItem | null => {
    const w = occurrencesOf(r, at(today), at(weekEnd))[0];
    return w ? item(r, w) : null;
  };
  const tab = (keep: (r: ReminderRow) => boolean) =>
    a.reminders
      .filter(keep)
      .map(nextOf)
      .filter((x): x is ReminderItem => x !== null)
      .sort((x, y) => x.at.localeCompare(y.at));

  const byId = new Map(a.reminders.map((r) => [r.id, r]));
  const history = [...a.logs]
    .filter((l) => l.status !== 'pending' && byId.has(l.reminder_id))
    .sort((x, y) => y.scheduled_for.localeCompare(x.scheduled_for))
    .map((l) => toItem(byId.get(l.reminder_id)!, new Date(l.scheduled_for).toISOString(), l, now));

  const lastLog = new Map<string, LogRow>();
  for (const l of a.logs) {
    const prev = lastLog.get(l.reminder_id);
    if (!prev || l.scheduled_for > prev.scheduled_for) lastLog.set(l.reminder_id, l);
  }
  const done = a.reminders
    .filter((r) => r.repeat_rule === null && lastLog.get(r.id)?.status === 'done')
    .map((r) => {
      const l = lastLog.get(r.id)!;
      return toItem(r, new Date(l.scheduled_for).toISOString(), l, now);
    });

  return {
    today: [...eventsIn(today, tomorrow), ...remindersIn(today, tomorrow)].sort(byKey),
    next7: [...eventsIn(tomorrow, weekEnd), ...remindersIn(tomorrow, weekEnd)].sort(byKey),
    tabs: {
      mine: tab((r) => r.for_user_id === a.meId),
      setByMe: tab((r) => r.created_by === a.meId && r.for_user_id !== a.meId),
      family: tab((r) => r.visibility === 'everyone' && r.for_user_id !== a.meId && r.created_by !== a.meId),
      history,
    },
    done,
  };
}
