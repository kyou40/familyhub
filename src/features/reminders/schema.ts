// The reminder form (spec D.4 Validation, FR-034 to FR-038).
import { z } from 'zod';
import { fromZonedTime } from 'date-fns-tz';
import { LIMITS, charLength } from '@shared/limits';
import type { RepeatRule } from '@shared/recurrence';
import type { AlertScope, ReminderCategory, Visibility } from './selectors';

export const REMINDER_CATEGORIES: ReminderCategory[] = ['medication', 'appointment', 'other'];
export const REPEAT_CHOICES = ['none', 'daily', 'weekly', 'monthly', 'yearly', 'interval'] as const;

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date.');

export const reminderSchema = z
  .object({
    title: z
      .string()
      .trim()
      .refine((s) => charLength(s) >= LIMITS.reminderTitle.min && charLength(s) <= LIMITS.reminderTitle.max, {
        message: 'Title must be 1 to 120 characters.',
      }),
    note: z.string().trim().max(LIMITS.reminderNote.max, 'Note must be 300 characters or fewer.'),
    category: z.enum(['medication', 'appointment', 'other']),
    date,
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Choose a time.'),
    for_user_id: z.string().min(1),
    visibility: z.enum(['private', 'everyone']),
    alert_scope: z.enum(['none', 'member', 'everyone']),
    alert_user_id: z.string(),
    repeat: z.enum(REPEAT_CHOICES),
    days: z.array(z.number().int().min(0).max(6)),
    every_days: z.coerce.number(),
    end_date: z.union([date, z.literal('')]),
  })
  .superRefine((v, ctx) => {
    const max = new Date();
    max.setFullYear(max.getFullYear() + LIMITS.reminderMaxYearsAhead);
    if (v.date > max.toISOString().slice(0, 10)) {
      ctx.addIssue({ code: 'custom', path: ['date'], message: 'Choose a date within 2 years.' });
    }
    if (v.repeat === 'weekly' && v.days.length === 0) {
      ctx.addIssue({ code: 'custom', path: ['days'], message: 'Choose at least one day.' });
    }
    if (v.repeat === 'interval' && !(Number.isInteger(v.every_days) && v.every_days >= 2 && v.every_days <= 30)) {
      ctx.addIssue({ code: 'custom', path: ['every_days'], message: 'Choose every 2 to 30 days.' });
    }
    if (v.repeat !== 'none' && v.end_date && v.end_date < v.date) {
      ctx.addIssue({ code: 'custom', path: ['end_date'], message: 'The end must be after the start.' });
    }
    if (v.alert_scope === 'member' && !v.alert_user_id) {
      ctx.addIssue({ code: 'custom', path: ['alert_user_id'], message: 'Choose who to alert.' });
    }
  });
export type ReminderFormValues = z.infer<typeof reminderSchema>;

export type ReminderPayload = {
  title: string;
  note: string;
  category: ReminderCategory;
  starts_at: string;
  for_user_id: string;
  visibility: Visibility;
  alert_scope: AlertScope;
  alert_user_id: string | null;
  repeat_rule: RepeatRule | null;
  end_date: string | null;
};

export function toRepeatRule(v: Pick<ReminderFormValues, 'repeat' | 'days' | 'every_days'>): RepeatRule | null {
  switch (v.repeat) {
    case 'none':
      return null;
    case 'weekly':
      return { type: 'weekly', days: [...v.days].sort() };
    case 'interval':
      return { type: 'interval', every_days: v.every_days };
    default:
      return { type: v.repeat };
  }
}

/** Times are entered on the setter's own wall clock (the zone they see). */
export function toReminderPayload(v: ReminderFormValues, tz: string): ReminderPayload {
  const repeat_rule = toRepeatRule(v);
  return {
    title: v.title,
    note: v.note,
    category: v.category,
    starts_at: fromZonedTime(`${v.date}T${v.time}:00`, tz).toISOString(),
    for_user_id: v.for_user_id,
    visibility: v.visibility,
    alert_scope: v.alert_scope,
    alert_user_id: v.alert_scope === 'member' ? v.alert_user_id : null,
    repeat_rule,
    end_date: repeat_rule && v.end_date ? v.end_date : null,
  };
}
