// Push rules (FR-092 to FR-095, L.2). Pure and runtime-agnostic.
import { formatInTimeZone } from 'date-fns-tz';
import { LIMITS } from '../limits.ts';

export type NotificationType = 'reminder_due' | 'reminder_missed' | 'chat_message' | 'chat_mention' | 'event_reminder';
export type NotificationRow = {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string;
  target_url: string;
  created_at: string;
};
export type Prefs = { missed: boolean; event: boolean; chat: boolean; chat_muted: boolean; show_med_titles_in_push?: boolean };
export type QuietHours = { start: string; end: string } | null;

/** Short push text; a Medication title stays private unless the member opted in (FR-092). */
export function pushText(
  n: NotificationRow,
  prefs: Prefs,
  category?: 'medication' | 'appointment' | 'other',
  timeText?: string,
): { title: string; body: string } {
  if (n.type === 'reminder_due' && category === 'medication' && !prefs.show_med_titles_in_push) {
    return { title: 'FamilyHub', body: timeText ? `Time for your reminder (${timeText})` : 'Time for your reminder' };
  }
  return { title: n.title.slice(0, 80), body: n.body.slice(0, 120) };
}

function inQuietHours(q: QuietHours, now: string, tz: string): boolean {
  if (!q) return false;
  const t = formatInTimeZone(new Date(now), tz, 'HH:mm');
  return q.start <= q.end ? t >= q.start && t < q.end : t >= q.start || t < q.end;
}

export function pushDecision(n: NotificationRow, prefs: Prefs, quiet: QuietHours, now: string, tz: string): 'send' | 'skip' {
  switch (n.type) {
    case 'reminder_due':
      return 'send'; // FR-094: never suppressed.
    case 'reminder_missed':
      return prefs.missed ? 'send' : 'skip'; // FR-095: quiet hours do not apply.
    case 'event_reminder':
      return prefs.event && !inQuietHours(quiet, now, tz) ? 'send' : 'skip';
    case 'chat_message':
      return prefs.chat && !prefs.chat_muted && !inQuietHours(quiet, now, tz) ? 'send' : 'skip';
    case 'chat_mention':
      // DEC-22: being @mentioned gets through chat settings, but quiet hours still hold.
      return !inQuietHours(quiet, now, tz) ? 'send' : 'skip';
  }
}

/** After `attempts` failed sends: retry after 1, 5 and 15 minutes within the window, else null. */
export function nextRetryAt(attempts: number, createdAt: string, type: NotificationType, now: string): string | null {
  const delays = LIMITS.pushRetryMinutes;
  if (attempts < 1 || attempts > delays.length) return null;
  const next = Date.parse(now) + delays[attempts - 1]! * 60_000;
  const windowMin = type === 'reminder_due' ? LIMITS.missedAfterMinutes : 60;
  return next > Date.parse(createdAt) + windowMin * 60_000 ? null : new Date(next).toISOString();
}
