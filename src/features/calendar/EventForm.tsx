import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { formatInTimeZone } from 'date-fns-tz';
import { Button } from '@/components/ui/button';
import { FormAlert, TextAreaField, TextField } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select-field';
import { useToast } from '@/components/feedback/Toaster';
import { useMembers } from '@/features/family/api';
import { toAppError } from '@/lib/errors';
import { createEvent, updateEvent } from './api';
import { CATEGORIES } from './categories';
import type { EventRow } from './expand';
import { eventFormSchema, toEventPayload, type EventFormValues, type EventPayload } from './schema';

export function defaultsFor(event: EventRow | null, tz: string, date?: string): EventFormValues {
  if (!event) {
    return {
      title: '',
      all_day: false,
      date: date ?? formatInTimeZone(new Date(), tz, 'yyyy-MM-dd'),
      start_time: '09:00',
      end_time: '',
      end_date: '',
      place: '',
      description: '',
      category: 'family',
      repeat: 'none',
      reminder_minutes: '',
      participants: [],
    };
  }
  const local = (iso: string | null, f: string) =>
    iso ? formatInTimeZone(new Date(iso), tz, f) : '';
  return {
    title: event.title,
    all_day: event.all_day,
    date: event.all_day ? (event.start_date ?? '') : local(event.starts_at, 'yyyy-MM-dd'),
    start_time: event.all_day ? '' : local(event.starts_at, 'HH:mm'),
    end_time: event.all_day ? '' : local(event.ends_at, 'HH:mm'),
    end_date: event.all_day ? (event.end_date ?? '') : '',
    place: event.place,
    description: event.description,
    category: event.category,
    repeat: event.repeat,
    reminder_minutes: (event.reminder_minutes
      ? String(event.reminder_minutes)
      : '') as EventFormValues['reminder_minutes'],
    participants: event.everyone ? [] : event.event_participants.map((p) => p.user_id),
  };
}

/** Reminder time already past when saved: FR-057 / D.5 edge case. */
export function reminderTooSoon(p: EventPayload, now = new Date()): boolean {
  if (!p.reminder_minutes || !p.starts_at) return false;
  return new Date(p.starts_at).getTime() - p.reminder_minutes * 60_000 <= now.getTime();
}

export function EventForm({
  event,
  initial,
  timeZone,
  suggestionId,
  source,
  onSaved,
}: {
  event: EventRow | null;
  initial?: Partial<EventFormValues>;
  timeZone: string;
  suggestionId?: string;
  source?: 'manual' | 'ai_quick_add';
  onSaved: (saved: EventRow) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const members = useMembers();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: { ...defaultsFor(event, timeZone), ...initial },
  });
  const allDay = watch('all_day');
  const participants = watch('participants');

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const payload: EventPayload = {
      ...toEventPayload(values, timeZone),
      source: source ?? 'manual',
    };
    try {
      const saved = event
        ? await updateEvent(event.id, payload, values.participants, event.updated_at)
        : await createEvent(payload, values.participants, suggestionId);
      await queryClient.invalidateQueries({ queryKey: ['events'] });
      if (suggestionId) await queryClient.invalidateQueries({ queryKey: ['ai_suggestions'] });
      toast.success(reminderTooSoon(payload) ? t('calendar.form.tooSoon') : t('common.saved'));
      onSaved(saved);
    } catch (e) {
      setFormError(toAppError(e).message);
    }
  });

  const toggleParticipant = (id: string) => {
    const next = participants.includes(id)
      ? participants.filter((p) => p !== id)
      : [...participants, id];
    setValue('participants', next);
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
      <TextField
        label={t('calendar.form.title')}
        error={errors.title?.message}
        required
        {...register('title')}
      />
      <label className="flex min-h-touch items-center gap-3">
        <input type="checkbox" className="h-6 w-6" {...register('all_day')} />
        <span>{t('calendar.form.allDay')}</span>
      </label>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextField
          label={t('calendar.form.date')}
          type="date"
          error={errors.date?.message}
          required
          {...register('date')}
        />
        {allDay ? (
          <TextField
            label={t('calendar.form.endDate')}
            type="date"
            error={errors.end_date?.message}
            {...register('end_date')}
          />
        ) : (
          <>
            <TextField
              label={t('calendar.form.start')}
              type="time"
              error={errors.start_time?.message}
              {...register('start_time')}
            />
            <TextField
              label={t('calendar.form.end')}
              type="time"
              error={errors.end_time?.message}
              {...register('end_time')}
            />
          </>
        )}
      </div>
      <TextField
        label={t('calendar.form.place')}
        error={errors.place?.message}
        {...register('place')}
      />
      <SelectField
        label={t('calendar.form.category')}
        options={CATEGORIES.map((c) => ({ value: c, label: t(`calendar.categories.${c}`) }))}
        {...register('category')}
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="font-medium">{t('calendar.form.participants')}</legend>
        <p className="text-sm text-muted">{t('calendar.form.everyoneHint')}</p>
        <div className="flex flex-wrap gap-2">
          {members.data?.map((m) => (
            <label
              key={m.user_id}
              className="flex min-h-touch items-center gap-2 rounded-lg border-2 border-border px-3"
            >
              <input
                type="checkbox"
                className="h-5 w-5"
                checked={participants.includes(m.user_id)}
                onChange={() => toggleParticipant(m.user_id)}
              />
              {m.display_name}
            </label>
          ))}
        </div>
      </fieldset>
      <SelectField
        label={t('calendar.form.repeat')}
        options={(['none', 'weekly', 'monthly', 'yearly'] as const).map((r) => ({
          value: r,
          label: t(`calendar.repeat.${r}`),
        }))}
        {...register('repeat')}
      />
      <SelectField
        label={t('calendar.reminder.label')}
        options={[
          { value: '', label: t('calendar.reminder.none') },
          { value: '15', label: t('calendar.reminder.15') },
          { value: '60', label: t('calendar.reminder.60') },
          { value: '1440', label: t('calendar.reminder.1440') },
        ]}
        {...register('reminder_minutes')}
      />
      <TextAreaField
        label={t('calendar.form.description')}
        error={errors.description?.message}
        {...register('description')}
      />
      {event && event.repeat !== 'none' ? (
        <p className="text-sm text-muted">{t('calendar.form.seriesNote')}</p>
      ) : null}
      <FormAlert message={formError} />
      <Button type="submit" size="lg" loading={isSubmitting}>
        {t('calendar.form.save')}
      </Button>
    </form>
  );
}
