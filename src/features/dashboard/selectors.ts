// The Dashboard (FR-050, DEC-49): the filter Mine, Family or History decides what Today
// shows: today's events with the reminders for me (Mine) or for the rest of the family
// (Family), in time order (all-day events first), or the History list. Below it, the
// next 7 days with the same filter (DEC-62), then the Done section (FR-048). A note swiped
// off on Home is left out of Today, as on Home.
import { formatInTimeZone } from '@shared/tz';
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
  today: { mine: DashItem[]; family: DashItem[] };
  upcoming: { mine: DashItem[]; family: DashItem[] };
  history: ReminderItem[];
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
  /** A note swiped off the Home panel (DEC-21, DEC-31): left out of Today. */
  isTorn?: (item: ReminderItem) => boolean;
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

  const todayEvents = eventsIn(today, tomorrow);
  const todayReminders = remindersIn(today, tomorrow).filter((i) => !(i.kind === 'reminder' && a.isTorn?.(i)));
  const forMe = (i: DashItem) => i.kind === 'reminder' && i.forUserId === a.meId;
  const upcomingEvents = eventsIn(tomorrow, weekEnd);
  const upcomingReminders = remindersIn(tomorrow, weekEnd);
  return {
    today: {
      mine: [...todayEvents, ...todayReminders.filter(forMe)].sort(byKey),
      family: [...todayEvents, ...todayReminders.filter((i) => !forMe(i))].sort(byKey),
    },
    upcoming: {
      mine: [...upcomingEvents, ...upcomingReminders.filter(forMe)].sort(byKey),
      family: [...upcomingEvents, ...upcomingReminders.filter((i) => !forMe(i))].sort(byKey),
    },
    history,
    done,
  };
}
