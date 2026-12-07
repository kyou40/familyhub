import { formatInTimeZone } from '@shared/tz';

/** Local calendar date (YYYY-MM-DD) of an instant in a time zone. */
export function localDate(iso: string, tz: string): string {
  return formatInTimeZone(new Date(iso), tz, 'yyyy-MM-dd');
}

/** Time in the device's 12 or 24-hour style (F.4 Forms). */
export function formatTime(iso: string, tz: string): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: tz,
  }).format(new Date(iso));
}

/** "Saturday 5 December" for a YYYY-MM-DD date. */
export function describeDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d!, 12));
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
    .format(dt)
    .replace(',', '');
}

export function formatDateTime(iso: string, tz: string): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: tz,
  }).format(new Date(iso));
}

/** DEC-62: the time alone for today; for another day, the day as well ("Wed, 9 Dec, 3:00 am"). */
export function formatWhen(iso: string, tz: string, now: Date = new Date()): string {
  return localDate(iso, tz) === localDate(now.toISOString(), tz) ? formatTime(iso, tz) : formatDateTime(iso, tz);
}

/** Short relative age: "3 minutes ago". */
export function minutesAgo(iso: string, now: Date = new Date()): number {
  return Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 60000));
}
