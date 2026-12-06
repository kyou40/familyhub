// States an AI draft in words for the preview card (FR-061, FR-062: the resolved
// date is always shown in words). Runtime-agnostic.
import type { DraftEvent } from './schemas.ts';

const REPEAT_WORDS = { none: '', weekly: 'every week', monthly: 'every month', yearly: 'every year' };

export function timeWords(hhmm: string): string {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

const WORDS = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });

/** "Monday 7 December". Built from parts, so it reads the same in every browser. */
export function dateWords(date: string): string {
  // Noon UTC formatted in UTC: the calendar date never shifts.
  const parts = WORDS.formatToParts(new Date(`${date}T12:00:00Z`));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('weekday')} ${part('day')} ${part('month')}`;
}

export function listWords(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** `names` maps user id → first name. */
export function describeEvent(d: DraftEvent, names: Record<string, string>): string {
  const parts = [d.title, dateWords(d.date)];
  if (d.all_day || !d.start_time) parts.push('all day');
  else parts.push(d.end_time ? `${timeWords(d.start_time)} to ${timeWords(d.end_time)}` : timeWords(d.start_time));
  if (d.place) parts.push(`at ${d.place}`);
  const people = d.participants.map((id) => names[id]).filter((n): n is string => Boolean(n));
  parts.push(people.length > 0 ? listWords(people) : 'everyone');
  if (REPEAT_WORDS[d.repeat]) parts.push(REPEAT_WORDS[d.repeat]);
  return parts.join(', ');
}
