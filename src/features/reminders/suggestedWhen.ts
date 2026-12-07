// DEC-65: the first date and time a new reminder form offers. It used to be "an hour from
// now", so a card accepted after midnight set a 3 AM reminder that rang in the night.
import { formatInTimeZone } from '@shared/tz';
import { addLocalDays } from '@shared/recurrence';

const MORNING = '09:00';
const FIRST_HOUR = 7; // 07:00 to 21:00 are day hours
const LAST_HOUR = 21;

/** The next full hour if it is a day hour, otherwise 9 AM; a later day given is at 9 AM. */
export function suggestedWhen(now: Date, tz: string, date?: string): { date: string; time: string } {
  const today = formatInTimeZone(now, tz, 'yyyy-MM-dd');
  if (date && date > today) return { date, time: MORNING };
  const next = new Date(now.getTime() + 60 * 60_000);
  const day = formatInTimeZone(next, tz, 'yyyy-MM-dd');
  const hour = Number(formatInTimeZone(next, tz, 'HH'));
  if (day === today && hour >= FIRST_HOUR && hour <= LAST_HOUR) return { date: day, time: `${String(hour).padStart(2, '0')}:00` };
  if (day === today && hour < FIRST_HOUR) return { date: today, time: MORNING };
  return { date: addLocalDays(today, 1), time: MORNING };
}
