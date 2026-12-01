// Turns a validated AI draft into what create_event takes, or into event-form
// values for Edit. Runtime-agnostic: the quick-add function and the browser share it.
import { fromZonedTime } from 'date-fns-tz';
import type { DraftEvent } from './schemas.ts';

export type DraftPayload = {
  title: string;
  description: string;
  place: string;
  all_day: boolean;
  starts_at: string | null;
  ends_at: string | null;
  start_date: string | null;
  end_date: string | null;
  category: DraftEvent['category'];
  repeat: DraftEvent['repeat'];
  reminder_minutes: number | null;
  source: 'ai_quick_add';
};

export function draftToPayload(d: DraftEvent, tz: string): { payload: DraftPayload; participantIds: string[] } {
  const at = (t: string) => fromZonedTime(`${d.date}T${t}:00`, tz).toISOString();
  const timed = !d.all_day && d.start_time !== null;
  return {
    payload: {
      title: d.title,
      description: '',
      place: d.place ?? '',
      all_day: !timed,
      starts_at: timed ? at(d.start_time!) : null,
      ends_at: timed && d.end_time ? at(d.end_time) : null,
      start_date: timed ? null : d.date,
      end_date: null,
      category: d.category,
      repeat: d.repeat,
      reminder_minutes: d.reminder_minutes,
      source: 'ai_quick_add',
    },
    participantIds: d.participants,
  };
}

export function draftToFormValues(d: DraftEvent) {
  return {
    title: d.title,
    all_day: d.all_day,
    date: d.date,
    start_time: d.start_time ?? '',
    end_time: d.end_time ?? '',
    end_date: '',
    place: d.place ?? '',
    description: '',
    category: d.category,
    repeat: d.repeat,
    reminder_minutes: (d.reminder_minutes === null ? '' : String(d.reminder_minutes)) as '' | '15' | '60' | '1440',
    participants: d.participants,
  };
}
