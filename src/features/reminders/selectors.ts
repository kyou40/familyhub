// What the Reminders panel shows (FR-049): occurrences are computed from each reminder's
// repeat rule on the wall clock of the person it is for, then bucketed by the viewer's
// local day. Logs (created by the Scheduler) give each occurrence its status.
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { addLocalDays, occurrencesBetween, type RepeatRule } from '@shared/recurrence';

export type ReminderCategory = 'medication' | 'appointment' | 'other';
export type Visibility = 'private' | 'everyone';
export type AlertScope = 'none' | 'member' | 'everyone';

export type ReminderRow = {
  id: string;
  family_id: string;
  created_by: string | null;
  for_user_id: string;
  title: string;
  note: string;
  category: ReminderCategory;
  starts_at: string;
  time_zone: string;
  repeat_rule: RepeatRule | null;
  end_date: string | null;
  visibility: Visibility;
  visibility_locked: boolean;
  alert_scope: AlertScope;
  alert_user_id: string | null;
  created_at: string;
  updated_at: string;
};

export type LogRow = {
  id: string;
  reminder_id: string;
  scheduled_for: string;
  status: 'pending' | 'done' | 'skipped' | 'missed';
  acted_by: string | null;
  acted_at: string | null;
  late: boolean;
};

export type ReminderItem = {
  reminderId: string;
  logId: string | null;
  title: string;
  category: ReminderCategory;
  forUserId: string;
  at: string;
  status: 'upcoming' | 'due' | 'overdue' | 'done' | 'skipped' | 'missed';
  late: boolean;
  actedBy: string | null;
  actedAt: string | null;
  visibility: Visibility;
};

/** FR-037: Nobody for yourself, the setter for someone else, Everyone with Everyone. */
export function defaultAlert(
  forUserId: string,
  meId: string,
  visibility: Visibility,
): { scope: 'none' } | { scope: 'everyone' } | { scope: 'member'; userId: string } {
  if (visibility === 'everyone') return { scope: 'everyone' };
  return forUserId === meId ? { scope: 'none' } : { scope: 'member', userId: meId };
}

export const startOfLocalDay = (date: string, tz: string) => fromZonedTime(`${date}T00:00:00`, tz).toISOString();

export const logKey = (reminderId: string, at: string) => `${reminderId}|${new Date(at).toISOString()}`;

export function indexLogs(logs: LogRow[]): Map<string, LogRow> {
  const m = new Map<string, LogRow>();
  for (const l of logs) m.set(logKey(l.reminder_id, l.scheduled_for), l);
  return m;
}

/** Occurrence instants of a reminder in [from, to), on the wall clock of the person it is for. */
export const occurrencesOf = (r: ReminderRow, from: string, to: string) =>
  occurrencesBetween({ rule: r.repeat_rule, startsAt: r.starts_at, timeZone: r.time_zone, endDate: r.end_date, from, to });

/** One occurrence as a list item; a log (from the Scheduler) gives its status. */
export function toItem(r: ReminderRow, at: string, log: LogRow | undefined, now: number): ReminderItem {
  const due = Date.parse(at) <= now;
  const status: ReminderItem['status'] = !log
    ? due
      ? 'due'
      : 'upcoming'
    : log.status === 'pending'
      ? due
        ? 'overdue'
        : 'due'
      : log.status;
  return {
    reminderId: r.id,
    logId: log?.id ?? null,
    title: r.title,
    category: r.category,
    forUserId: r.for_user_id,
    at,
    status,
    late: log?.late ?? false,
    actedBy: log?.acted_by ?? null,
    actedAt: log?.acted_at ?? null,
    visibility: r.visibility,
  };
}

export function buildPanel(a: {
  reminders: ReminderRow[];
  logs: LogRow[];
  meId: string;
  now: string;
  tz: string;
}): { today: ReminderItem[]; upcoming: ReminderItem[]; family: ReminderItem[] } {
  const now = Date.parse(a.now);
  const todayDate = formatInTimeZone(new Date(a.now), a.tz, 'yyyy-MM-dd');
  const todayStart = startOfLocalDay(todayDate, a.tz);
  const tomorrowStart = startOfLocalDay(addLocalDays(todayDate, 1), a.tz);
  const weekEnd = startOfLocalDay(addLocalDays(todayDate, 8), a.tz);

  const logByKey = indexLogs(a.logs);
  const occurrences = occurrencesOf;
  const item = (r: ReminderRow, at: string) => toItem(r, at, logByKey.get(logKey(r.id, at)), now);

  const byTime = (x: ReminderItem, y: ReminderItem) => x.at.localeCompare(y.at);
  const mine = a.reminders.filter((r) => r.for_user_id === a.meId);
  const today = mine.flatMap((r) => occurrences(r, todayStart, tomorrowStart).map((at) => item(r, at))).sort(byTime);
  const upcoming = mine
    .map((r) => occurrences(r, tomorrowStart, weekEnd)[0])
    .map((at, i) => (at ? item(mine[i]!, at) : null))
    .filter((x): x is ReminderItem => x !== null)
    .sort(byTime);
  const others = a.reminders.filter((r) => r.visibility === 'everyone' && r.for_user_id !== a.meId);
  const family = others
    .map((r) => {
      const at = occurrences(r, todayStart, weekEnd)[0];
      return at ? item(r, at) : null;
    })
    .filter((x): x is ReminderItem => x !== null)
    .sort(byTime);
  return { today, upcoming, family };
}
