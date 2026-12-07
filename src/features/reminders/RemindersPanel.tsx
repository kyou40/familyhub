import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { CollapsibleSection } from '@/components/ui/collapsible-section';
import { useToast } from '@/components/feedback/Toaster';
import { useMe } from '@/features/auth/SessionContext';
import { useMembers } from '@/features/family/api';
import { toAppError } from '@/lib/errors';
import { formatTime, formatWhen } from '@/lib/time';
import { actOnOccurrence, actOnOccurrenceAt, useReminderLogs, useReminders } from './api';
import { buildPanel, type ReminderItem } from './selectors';
import { StickyNote, useTornNotes } from './StickyNote';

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

/** Which occurrence a busy button belongs to: its log, or the reminder and time before it has one. */
const busyKey = (item: ReminderItem) => item.logId ?? `${item.reminderId}|${item.at}`;

export function useTick() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  /** True once the action is recorded; false (with a message) when it could not be. */
  const act = async (item: ReminderItem, action: 'done' | 'skip'): Promise<boolean> => {
    setBusy(`${busyKey(item)}:${action}`);
    try {
      // With no log yet (not due, or the Scheduler has not reached it), one is made as Done (DEC-39).
      if (item.logId) await actOnOccurrence(item.logId, action);
      else await actOnOccurrenceAt(item.reminderId, item.at, action);
      await queryClient.invalidateQueries({ queryKey: ['reminder_logs'] });
      return true;
    } catch (e) {
      toast.error(toAppError(e).message);
      return false;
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
        <span className="text-sm text-muted">{formatWhen(item.at, timeZone)}</span>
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
      {(mine && TICKABLE.has(item.status)) || actions ? (
        <div className="flex flex-wrap gap-2">
          {mine && TICKABLE.has(item.status) ? (
            <>
              <Button size="sm" loading={busy === `${busyKey(item)}:done`} onClick={() => act(item, 'done')}>
                {doneLabel}
              </Button>
              {item.status !== 'missed' ? (
                <Button size="sm" variant="secondary" loading={busy === `${busyKey(item)}:skip`} onClick={() => act(item, 'skip')}>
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

/** Home's Reminders panel as sticky notes: Today and Family (FR-049, DEC-21, DEC-37); added from the Dashboard (DEC-25). */
export function RemindersPanel() {
  const { t } = useTranslation();
  const me = useMe();
  const { panel } = usePanelData();
  const { act } = useTick();
  const { tear, visible } = useTornNotes();
  const names = useFirstNames();

  const notes = (items: ReminderItem[]) => (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-4 overflow-x-hidden pb-2 pl-1 pr-0 pt-2">
      {items.map((i) => (
        <StickyNote
          key={`${i.reminderId}-${i.at}`}
          item={i}
          meId={me.id}
          timeZone={me.timeZone}
          names={names}
          act={act}
          onTear={tear}
        />
      ))}
    </ul>
  );

  const section = (key: 'today' | 'family', all: ReminderItem[]) => {
    const items = visible(all);
    if (items.length === 0 && key !== 'today') return null;
    return (
      <section aria-labelledby={`rem-${key}`} className="flex flex-col gap-3">
        <h3 id={`rem-${key}`} className="font-semibold">
          {t(`reminders.${key}`)}
        </h3>
        {items.length === 0 ? <p className="text-sm text-muted">{t('reminders.empty')}</p> : notes(items)}
      </section>
    );
  };

  // DEC-62: my reminders for the coming days, folded away by default so Home stays calm (DEC-37).
  const upcoming = visible(panel.upcoming);

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold">{t('reminders.title')}</h2>
      {section('today', panel.today)}
      {upcoming.length > 0 ? (
        <CollapsibleSection
          id="rem-next7"
          title={t('reminders.next7', { count: upcoming.length })}
          storageKey="homeNext7"
          defaultOpen={false}
          level={3}
          headingClassName="font-semibold"
        >
          {notes(upcoming)}
        </CollapsibleSection>
      ) : null}
      {section('family', panel.family)}
    </div>
  );
}
