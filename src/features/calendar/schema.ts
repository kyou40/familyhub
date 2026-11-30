import { z } from 'zod';
import { fromZonedTime } from 'date-fns-tz';
import { LIMITS, charLength } from '@shared/limits';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date.');
const time = z.string().regex(/^\d{2}:\d{2}$/);

/** The event form (D.5 Validation). Dates and times are in the member's time zone. */
export const eventFormSchema = z
  .object({
    title: z
      .string()
      .trim()
      .refine((s) => charLength(s) >= 1 && charLength(s) <= LIMITS.eventTitle.max, {
        message: 'Title must be 1 to 120 characters.',
      }),
    all_day: z.boolean(),
    date,
    start_time: z.union([time, z.literal('')]),
    end_time: z.union([time, z.literal('')]),
    end_date: z.union([date, z.literal('')]),
    place: z.string().trim().max(LIMITS.eventPlace.max, 'Place must be 120 characters or fewer.'),
    description: z
      .string()
      .trim()
      .max(LIMITS.eventDescription.max, 'Description must be 1,000 characters or fewer.'),
    category: z.enum(['medical', 'family', 'work_school', 'birthday', 'other']),
    repeat: z.enum(['none', 'weekly', 'monthly', 'yearly']),
    reminder_minutes: z.union([z.literal(''), z.literal('15'), z.literal('60'), z.literal('1440')]),
    participants: z.array(z.string()),
  })
  .superRefine((v, ctx) => {
    if (!v.all_day && !v.start_time) {
      ctx.addIssue({ code: 'custom', path: ['start_time'], message: 'Choose a start time.' });
    }
    if (!v.all_day && v.start_time && v.end_time && v.end_time <= v.start_time) {
      ctx.addIssue({
        code: 'custom',
        path: ['end_time'],
        message: 'The end must be after the start.',
      });
    }
    if (v.all_day && v.end_date && v.end_date < v.date) {
      ctx.addIssue({
        code: 'custom',
        path: ['end_date'],
        message: 'The end must be after the start.',
      });
    }
  });
export type EventFormValues = z.infer<typeof eventFormSchema>;

export type EventPayload = {
  title: string;
  description: string;
  place: string;
  all_day: boolean;
  starts_at: string | null;
  ends_at: string | null;
  start_date: string | null;
  end_date: string | null;
  category: EventFormValues['category'];
  repeat: EventFormValues['repeat'];
  reminder_minutes: number | null;
  source?: 'manual' | 'ai_quick_add';
};

export function toEventPayload(v: EventFormValues, tz: string): EventPayload {
  const at = (t: string) => fromZonedTime(`${v.date}T${t}:00`, tz).toISOString();
  return {
    title: v.title,
    description: v.description,
    place: v.place,
    all_day: v.all_day,
    starts_at: v.all_day ? null : at(v.start_time),
    ends_at: v.all_day || !v.end_time ? null : at(v.end_time),
    start_date: v.all_day ? v.date : null,
    end_date: v.all_day && v.end_date && v.end_date !== v.date ? v.end_date : null,
    category: v.category,
    repeat: v.repeat,
    reminder_minutes: v.reminder_minutes ? Number(v.reminder_minutes) : null,
  };
}
