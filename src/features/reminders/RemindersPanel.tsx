import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/components/feedback/Toaster';
import { useMe } from '@/features/auth/SessionContext';
import { useMembers } from '@/features/family/api';
import { toAppError } from '@/lib/errors';
import { formatTime } from '@/lib/time';
import { actOnOccurrence, useReminderLogs, useReminders } from './api';
import { LazyReminderForm } from '@/components/forms/LazyForms';
import { buildPanel, type ReminderItem } from './selectors';

/** Panel data, refreshed every minute so Due becomes Overdue without a reload. */
export function usePanelData() {
  const me = useMe();
  const [now, setNow] = useState(() => new Date().toISOString());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date().toISOString()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const [since] = useState(() => new Date(Date.now() - 8 * 86_400_000).toISOString());
  const reminders = useReminders();
  const logs = useReminderLogs(since);
  const panel = useMemo(
    () =>
      buildPanel({ reminders: reminders.data ?? [], logs: logs.data ?? [], meId: me.id, now, tz: me.timeZone }),
    [reminders.data, logs.data, me.id, me.timeZone, now],
  );
  return { panel, loading: reminders.isLoading || logs.isLoading };
}

export function useTick() {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const act = async (item: ReminderItem, action: 'done' | 'skip') => {
    if (!item.logId) return;
    setBusy(`${item.logId}:${action}`);
    try {
      const r = await actOnOccurrence(item.logId, action);
      if (r.already_recorded) toast.success(t('reminders.alreadyRecorded'));
      await queryClient.invalidateQueries({ queryKey: ['reminder_logs'] });
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setBusy(null);
    }
  };
  return { act, busy };
}

const TICKABLE = new Set<ReminderItem['status']>(['due', 'overdue', 'missed']);

export function ReminderRowView({
  item,
  meId,
  timeZone,
  names,
  act,
  busy,
  showVisibility,
  actions,
}: {
  item: ReminderItem;
  meId: string;
  timeZone: string;
  names: Record<string, string>;
  act: (item: ReminderItem, action: 'done' | 'skip') => void;
  busy: string | null;
  /** The Dashboard shows who can see each reminder (FR-050). */
  showVisibility?: boolean;
  /** Extra buttons such as Edit and Delete. */
  actions?: ReactNode;
}) {
  const { t } = useTranslation();
  const mine = item.forUserId === meId;
  const doneLabel = item.category === 'medication' ? t('reminders.taken') : t('reminders.done');
  const statusLabel =
    item.status === 'done' && item.late ? t('reminders.doneLate') : t(`reminders.status.${item.status}`);
  const showStatus = item.status !== 'upcoming';
  return (
    <li className="flex flex-col gap-1 rounded-lg border-2 border-border p-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-medium">{item.title}</span>
        <span className="text-sm text-muted">{formatTime(item.at, timeZone)}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {!mine ? <span className="text-muted">{t('reminders.forWhom', { name: names[item.forUserId] ?? t('common.formerMember') })}</span> : null}
        {showVisibility ? (
          <span className="text-muted">
            {t('reminders.visibleTo', { who: t(`reminders.visibility.${item.visibility}`) })}
          </span>
        ) : null}
        {showStatus ? (
          <span className={item.status === 'overdue' || item.status === 'missed' ? 'font-semibold text-danger' : 'text-muted'}>
            {item.actedBy && !mine
              ? t('reminders.actedBy', {
                  status: statusLabel,
                  name: names[item.actedBy] ?? t('common.formerMember'),
                  time: item.actedAt ? formatTime(item.actedAt, timeZone) : '',
                })
              : item.actedAt
                ? t('reminders.statusAt', { status: statusLabel, time: formatTime(item.actedAt, timeZone) })
                : statusLabel}
          </span>
        ) : null}
      </div>
      {(mine && item.logId && TICKABLE.has(item.status)) || actions ? (
        <div className="flex flex-wrap gap-2">
          {mine && item.logId && TICKABLE.has(item.status) ? (
            <>
              <Button size="sm" loading={busy === `${item.logId}:done`} onClick={() => act(item, 'done')}>
                {doneLabel}
              </Button>
              {item.status !== 'missed' ? (
                <Button size="sm" variant="secondary" loading={busy === `${item.logId}:skip`} onClick={() => act(item, 'skip')}>
                  {t('reminders.skip')}
                </Button>
              ) : null}
            </>
          ) : null}
          {actions}
        </div>
      ) : null}
    </li>
  );
}

export function useFirstNames() {
  const members = useMembers();
  return useMemo(() => {
    const names: Record<string, string> = {};
    for (const m of members.data ?? []) names[m.user_id] = m.display_name;
    return names;
  }, [members.data]);
}

/** Home's Reminders panel: Today, Upcoming and Family (FR-049). */
export function RemindersPanel() {
  const { t } = useTranslation();
  const me = useMe();
  const { panel } = usePanelData();
  const { act, busy } = useTick();
  const names = useFirstNames();
  const [adding, setAdding] = useState(false);

  const section = (key: 'today' | 'upcoming' | 'family', items: ReminderItem[]) => (
    <section aria-labelledby={`rem-${key}`} className="flex flex-col gap-2">
      <h3 id={`rem-${key}`} className="font-semibold">
        {t(`reminders.${key}`)}
      </h3>
      {items.length === 0 ? (
        key === 'today' ? <p className="text-sm text-muted">{t('reminders.empty')}</p> : null
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((i) => (
            <ReminderRowView key={`${i.reminderId}-${i.at}`} item={i} meId={me.id} timeZone={me.timeZone} names={names} act={(x, a) => void act(x, a)} busy={busy} />
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">{t('reminders.title')}</h2>
        <Link to="/dashboard" className="underline underline-offset-4">
          {t('reminders.seeAll')}
        </Link>
      </div>
      <Button onClick={() => setAdding(true)}>
        <Plus className="h-5 w-5" aria-hidden />
        {t('reminders.add')}
      </Button>
      {section('today', panel.today)}
      {panel.upcoming.length > 0 ? section('upcoming', panel.upcoming) : null}
      {panel.family.length > 0 ? section('family', panel.family) : null}
      <Sheet open={adding} onOpenChange={setAdding} title={t('reminders.form.newTitle')}>
        {adding ? <LazyReminderForm reminder={null} onSaved={() => setAdding(false)} /> : null}
      </Sheet>
    </div>
  );
}
