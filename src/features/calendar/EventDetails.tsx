import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { StatusChip } from '@/components/feedback/StatusChip';
import { useToast } from '@/components/feedback/Toaster';
import { useMembers } from '@/features/family/api';
import { describeDate, formatTime, localDate } from '@/lib/time';
import { toAppError } from '@/lib/errors';
import { deleteEvent } from './api';
import { CategoryLabel } from './categories';
import type { EventInstance } from './expand';

export function describeInstance(i: EventInstance, tz: string, allDayLabel: string): string {
  if (i.allDay) {
    const lastDay = i.end ? addDaysLocal(i.end, -1) : i.start;
    return lastDay !== i.start
      ? `${describeDate(i.start)} – ${describeDate(lastDay)}, ${allDayLabel.toLowerCase()}`
      : `${describeDate(i.start)}, ${allDayLabel.toLowerCase()}`;
  }
  const day = describeDate(localDate(i.start, tz));
  const end = i.end ? ` – ${formatTime(i.end, tz)}` : '';
  return `${day}, ${formatTime(i.start, tz)}${end}`;
}

function addDaysLocal(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y!, m! - 1, d! + n));
  return t.toISOString().slice(0, 10);
}

export function EventDetails({
  instance,
  meId,
  timeZone,
  onEdit,
  onClose,
}: {
  instance: EventInstance;
  meId: string;
  timeZone: string;
  onEdit: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const members = useMembers();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const e = instance.event;
  const nameOf = (id: string | null) =>
    members.data?.find((m) => m.user_id === id)?.display_name ?? t('common.formerMember');
  const who = e.everyone
    ? t('calendar.everyone')
    : e.event_participants.map((p) => nameOf(p.user_id)).join(', ');
  const mine = e.created_by === meId;

  const onDelete = async () => {
    setBusy(true);
    try {
      await deleteEvent(e.id);
      await queryClient.invalidateQueries({ queryKey: ['events'] });
      toast.success(t('calendar.details.deleted'));
      onClose();
    } catch (err) {
      toast.error(toAppError(err).message);
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <CategoryLabel category={e.category} />
        {e.source !== 'manual' ? (
          <StatusChip status="ai_added" label={t('calendar.aiAdded')} />
        ) : null}
      </div>
      <dl className="flex flex-col gap-3">
        <div>
          <dt className="text-sm text-muted">{t('calendar.details.when')}</dt>
          <dd>{describeInstance(instance, timeZone, t('calendar.allDay'))}</dd>
          {e.repeat !== 'none' ? (
            <dd className="text-sm text-muted">{t(`calendar.repeat.${e.repeat}`)}</dd>
          ) : null}
          {e.reminder_minutes ? (
            <dd className="text-sm text-muted">{t(`calendar.reminder.${e.reminder_minutes}`)}</dd>
          ) : null}
        </div>
        {e.place ? (
          <div>
            <dt className="text-sm text-muted">{t('calendar.details.where')}</dt>
            <dd>{e.place}</dd>
          </div>
        ) : null}
        <div>
          <dt className="text-sm text-muted">{t('calendar.details.who')}</dt>
          <dd>{who}</dd>
        </div>
        {e.description ? <dd className="whitespace-pre-wrap">{e.description}</dd> : null}
        <dd className="text-sm text-muted">
          {t('calendar.details.createdBy', { name: nameOf(e.created_by) })}
        </dd>
      </dl>
      {mine ? (
        <div className="flex gap-2">
          <Button onClick={onEdit}>{t('calendar.details.edit')}</Button>
          <Button variant="destructive" onClick={() => setConfirming(true)}>
            {t('calendar.details.delete')}
          </Button>
        </div>
      ) : null}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t('calendar.details.deleteTitle', { title: e.title })}
        body={t('calendar.details.deleteBody')}
        confirmLabel={t('calendar.details.delete')}
        busy={busy}
        onConfirm={() => void onDelete()}
      />
    </div>
  );
}
