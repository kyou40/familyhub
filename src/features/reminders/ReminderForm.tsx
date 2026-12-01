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
import { useMe } from '@/features/auth/SessionContext';
import { useMembers } from '@/features/family/api';
import { updateMe } from '@/features/profile/api';
import { toAppError } from '@/lib/errors';
import { markPushOffer } from '@/features/notifications/PushOffer';
import { createReminder, setReminderVisibility, updateReminder } from './api';
import { MedicationEveryoneNotice, MedicationFirstNotice } from './MedicationNotices';
import { REMINDER_CATEGORIES, REPEAT_CHOICES, reminderSchema, toReminderPayload, type ReminderFormValues } from './schema';
import { defaultAlert, type ReminderRow, type Visibility } from './selectors';

const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

function defaultsFor(r: ReminderRow | null, meId: string, tz: string): ReminderFormValues {
  if (r) {
    const rule = r.repeat_rule;
    return {
      title: r.title,
      note: r.note,
      category: r.category,
      date: formatInTimeZone(new Date(r.starts_at), tz, 'yyyy-MM-dd'),
      time: formatInTimeZone(new Date(r.starts_at), tz, 'HH:mm'),
      for_user_id: r.for_user_id,
      visibility: r.visibility,
      alert_scope: r.alert_scope,
      alert_user_id: r.alert_user_id ?? '',
      repeat: rule?.type ?? 'none',
      days: rule?.type === 'weekly' ? rule.days : [],
      every_days: rule?.type === 'interval' ? rule.every_days : 2,
      end_date: r.end_date ?? '',
    };
  }
  const next = new Date(Date.now() + 60 * 60_000);
  return {
    title: '',
    note: '',
    category: 'other',
    date: formatInTimeZone(next, tz, 'yyyy-MM-dd'),
    time: `${formatInTimeZone(next, tz, 'HH')}:00`,
    for_user_id: meId,
    visibility: 'private',
    alert_scope: 'none',
    alert_user_id: '',
    repeat: 'none',
    days: [],
    every_days: 2,
    end_date: '',
  };
}

/** Create or edit a reminder (FR-034 to FR-038, FR-046, FR-047, FR-052). */
export function ReminderForm({
  reminder,
  initial,
  suggestionId,
  onSaved,
}: {
  reminder: ReminderRow | null;
  initial?: Partial<ReminderFormValues>;
  suggestionId?: string;
  onSaved: (saved: ReminderRow) => void;
}) {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const members = useMembers();
  const [formError, setFormError] = useState<string | null>(null);
  const [alertTouched, setAlertTouched] = useState(Boolean(reminder));
  const [medAcked, setMedAcked] = useState(Boolean(me.medNoticeAckAt));
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ReminderFormValues>({
    resolver: zodResolver(reminderSchema),
    defaultValues: { ...defaultsFor(reminder, me.id, me.timeZone), ...initial },
  });
  const category = watch('category');
  const visibility = watch('visibility');
  const alertScope = watch('alert_scope');
  const repeat = watch('repeat');
  const days = watch('days');

  // FR-037: the alert follows For and Who can see it until the member changes it.
  const applyAlertDefault = (forUserId: string, vis: Visibility) => {
    if (alertTouched) return;
    const d = defaultAlert(forUserId, me.id, vis);
    setValue('alert_scope', d.scope);
    setValue('alert_user_id', d.scope === 'member' ? d.userId : '');
  };

  const acknowledgeMedication = () => {
    setMedAcked(true);
    void updateMe(me.id, { med_notice_ack_at: new Date().toISOString() }).then(() =>
      queryClient.invalidateQueries({ queryKey: ['me'] }),
    );
  };

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const payload = toReminderPayload(values, me.timeZone);
    try {
      let saved: ReminderRow;
      if (reminder) {
        saved = await updateReminder(reminder.id, payload, reminder.updated_at);
        if (values.visibility !== reminder.visibility) {
          saved = await setReminderVisibility(reminder.id, values.visibility);
        }
      } else {
        saved = await createReminder(payload, suggestionId);
        // FR-091: the first reminder is the moment to offer notifications.
        markPushOffer();
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['reminders'] }),
        queryClient.invalidateQueries({ queryKey: ['ai_suggestions'] }),
      ]);
      toast.success(t('reminders.form.saved'));
      onSaved(saved);
    } catch (e) {
      setFormError(toAppError(e).message);
    }
  });

  const memberOptions = (members.data ?? []).map((m) => ({
    value: m.user_id,
    label: m.user_id === me.id ? `${m.display_name} (${t('common.you')})` : m.display_name,
  }));
  const forField = register('for_user_id');
  const visibilityField = register('visibility');
  const alertField = register('alert_scope');

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => void onSubmit(e)} noValidate>
      <TextField label={t('reminders.form.title')} error={errors.title?.message} required {...register('title')} />
      <SelectField
        label={t('reminders.form.category')}
        options={REMINDER_CATEGORIES.map((c) => ({ value: c, label: t(`reminders.categories.${c}`) }))}
        {...register('category')}
      />
      {category === 'medication' && !medAcked ? <MedicationFirstNotice onAcknowledge={acknowledgeMedication} /> : null}
      <div className="flex flex-wrap gap-3">
        <TextField label={t('reminders.form.date')} type="date" error={errors.date?.message} required {...register('date')} />
        <TextField label={t('reminders.form.time')} type="time" error={errors.time?.message} required {...register('time')} />
      </div>
      <SelectField
        label={t('reminders.form.for')}
        options={memberOptions}
        {...forField}
        onChange={(e) => {
          void forField.onChange(e);
          applyAlertDefault(e.target.value, visibility);
        }}
      />
      <SelectField
        label={t('reminders.form.visibility')}
        options={[
          { value: 'private', label: t('reminders.visibility.private') },
          { value: 'everyone', label: t('reminders.visibility.everyone') },
        ]}
        {...visibilityField}
        onChange={(e) => {
          void visibilityField.onChange(e);
          applyAlertDefault(watch('for_user_id'), e.target.value as Visibility);
        }}
      />
      {category === 'medication' && visibility === 'everyone' ? <MedicationEveryoneNotice /> : null}
      <SelectField
        label={t('reminders.form.alert')}
        options={[
          { value: 'none', label: t('reminders.alert.none') },
          { value: 'member', label: t('reminders.alert.member') },
          { value: 'everyone', label: t('reminders.alert.everyone') },
        ]}
        {...alertField}
        onChange={(e) => {
          void alertField.onChange(e);
          setAlertTouched(true);
        }}
      />
      {alertScope === 'member' ? (
        <SelectField
          label={t('reminders.form.alertWho')}
          error={errors.alert_user_id?.message}
          options={[{ value: '', label: t('reminders.form.choose') }, ...memberOptions]}
          {...register('alert_user_id', { onChange: () => setAlertTouched(true) })}
        />
      ) : null}
      <SelectField
        label={t('reminders.form.repeat')}
        options={REPEAT_CHOICES.map((r) => ({ value: r, label: t(`reminders.repeat.${r}`) }))}
        {...register('repeat')}
      />
      {repeat === 'weekly' ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="font-medium">{t('reminders.form.days')}</legend>
          <div className="flex flex-wrap gap-2">
            {WEEKDAY_KEYS.map((k, i) => (
              <label key={k} className="flex min-h-touch items-center gap-2 rounded-lg border-2 border-border px-3">
                <input
                  type="checkbox"
                  checked={days.includes(i)}
                  onChange={() =>
                    setValue('days', days.includes(i) ? days.filter((d) => d !== i) : [...days, i], {
                      shouldValidate: true,
                    })
                  }
                />
                {t(`reminders.weekdays.${k}`)}
              </label>
            ))}
          </div>
          {errors.days?.message ? <p className="text-danger">{errors.days.message}</p> : null}
        </fieldset>
      ) : null}
      {repeat === 'interval' ? (
        <TextField
          label={t('reminders.form.everyDays')}
          type="number"
          min={2}
          max={30}
          error={errors.every_days?.message}
          {...register('every_days')}
        />
      ) : null}
      {repeat !== 'none' ? (
        <TextField label={t('reminders.form.endDate')} type="date" error={errors.end_date?.message} {...register('end_date')} />
      ) : null}
      <TextAreaField label={t('reminders.form.note')} error={errors.note?.message} {...register('note')} />
      <FormAlert message={formError} />
      <Button type="submit" loading={isSubmitting}>
        {t('reminders.form.save')}
      </Button>
    </form>
  );
}
