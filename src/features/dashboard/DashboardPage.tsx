import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CollapsibleSection } from '@/components/ui/collapsible-section';
import { Sheet } from '@/components/ui/sheet';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { useToast } from '@/components/feedback/Toaster';
import { useMe } from '@/features/auth/SessionContext';
import { useEvents } from '@/features/calendar/api';
import { EventForm } from '@/features/calendar/EventForm';
import { clearDone, deleteReminder, useReminderLogs, useReminders } from '@/features/reminders/api';
import { ReminderForm } from '@/features/reminders/ReminderForm';
import { ReminderRowView, useFirstNames, useTick } from '@/features/reminders/RemindersPanel';
import { useTornNotes } from '@/features/reminders/StickyNote';
import type { ReminderItem, ReminderRow } from '@/features/reminders/selectors';
import { toAppError } from '@/lib/errors';
import { describeDate, formatWhen, localDate } from '@/lib/time';
import { buildDashboard, type DashItem } from './selectors';

type Tab = 'mine' | 'family' | 'history';
const TABS: Tab[] = ['mine', 'family', 'history'];

/**
 * The filter, then Today (events with my or the family's reminders) or History, then the
 * week's events and Done (FR-048, FR-050, DEC-49).
 */
export function DashboardPage() {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const names = useFirstNames();
  const { act, busy } = useTick();
  const [since] = useState(() => new Date(Date.now() - 30 * 86_400_000).toISOString());
  const reminders = useReminders();
  const logs = useReminderLogs(since);
  const events = useEvents();
  const { isTorn } = useTornNotes();
  const [tab, setTab] = useState<Tab>('mine');
  const [sheet, setSheet] = useState<'reminder' | 'event' | { edit: ReminderRow } | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [clearing, setClearing] = useState(false);
  const [busyClear, setBusyClear] = useState(false);
  const timers = useRef(new Map<string, number>());

  const rows = useMemo(() => (reminders.data ?? []).filter((r) => !hidden.has(r.id)), [reminders.data, hidden]);
  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const dash = useMemo(
    () =>
      buildDashboard({
        reminders: rows,
        logs: logs.data ?? [],
        events: events.data ?? [],
        meId: me.id,
        now: new Date().toISOString(),
        tz: me.timeZone,
        isTorn,
      }),
    [rows, logs.data, events.data, me.id, me.timeZone, isTorn],
  );
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['reminders'] }),
      queryClient.invalidateQueries({ queryKey: ['reminder_logs'] }),
    ]);

  // E.8: the delete waits 5 seconds behind an Undo.
  const remove = (id: string) => {
    setHidden((h) => new Set(h).add(id));
    const timer = window.setTimeout(() => {
      timers.current.delete(id);
      deleteReminder(id)
        .then(refresh)
        .catch((e) => {
          toast.error(toAppError(e).message);
          setHidden((h) => {
            const next = new Set(h);
            next.delete(id);
            return next;
          });
        });
    }, 5000);
    timers.current.set(id, timer);
  };

  const canEdit = (r: ReminderRow | undefined) => Boolean(r && (r.for_user_id === me.id || r.created_by === me.id));
  // DEC-27: a reminder everyone sees and that alerts everyone can be deleted by any member.
  const canDelete = (r: ReminderRow | undefined) =>
    canEdit(r) || Boolean(r && r.visibility === 'everyone' && r.alert_scope === 'everyone');
  const reminderRow = (i: ReminderItem, key: string, withActions = true) => {
    const r = byId.get(i.reminderId);
    return (
      <ReminderRowView
        key={key}
        item={i}
        meId={me.id}
        timeZone={me.timeZone}
        names={names}
        act={act}
        busy={busy}
        showVisibility
        actions={
          withActions && r && canDelete(r) ? (
            <>
              {canEdit(r) ? (
                <Button size="sm" variant="text" onClick={() => setSheet({ edit: r })}>
                  {t('dashboard.edit')}
                </Button>
              ) : null}
              <Button size="sm" variant="text" onClick={() => remove(r.id)}>
                {t('dashboard.delete')}
              </Button>
            </>
          ) : undefined
        }
      />
    );
  };

  const dashRow = (i: DashItem) =>
    i.kind === 'reminder' ? (
      reminderRow(i, `r-${i.reminderId}-${i.at}`)
    ) : (
      <li key={`e-${i.key}`} className="flex flex-col gap-1 rounded-lg border-2 border-border p-2">
        <Link to={`/calendar?event=${i.eventId}`} className="flex items-baseline justify-between gap-2 font-medium underline-offset-4 hover:underline">
          <span>{i.title}</span>
          <span className="text-sm font-normal text-muted">
            {i.allDay
              ? i.start === localDate(new Date().toISOString(), me.timeZone)
                ? t('calendar.allDay')
                : `${t('calendar.allDay')}, ${describeDate(i.start)}`
              : formatWhen(i.start, me.timeZone)}
          </span>
        </Link>
        <span className="text-sm text-muted">{t('dashboard.event')}</span>
      </li>
    );

  const upcoming = dash.upcoming[tab === 'history' ? 'mine' : tab];

  const section = (id: string, title: string, items: DashItem[], empty: string) => (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="text-xl font-semibold">
        {title}
      </h2>
      {items.length === 0 ? <p className="text-muted">{empty}</p> : <ul className="flex flex-col gap-2">{items.map(dashRow)}</ul>}
    </section>
  );

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 sm:p-6">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-semibold">{t('nav.dashboard')}</h1>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setSheet('reminder')}>
              <Plus className="h-5 w-5" aria-hidden />
              {t('reminders.add')}
            </Button>
            <Button variant="secondary" onClick={() => setSheet('event')}>
              <CalendarPlus className="h-5 w-5" aria-hidden />
              {t('calendar.add')}
            </Button>
          </div>
        </div>
        {/* DEC-49: the filter decides what Today shows. */}
        <div role="tablist" aria-label={t('dashboard.filter')} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {TABS.map((k) => (
            <Button
              key={k}
              id={`dash-tab-${k}`}
              role="tab"
              size="sm"
              className="shrink-0"
              aria-selected={tab === k}
              aria-controls="dash-filtered"
              variant={tab === k ? 'primary' : 'secondary'}
              onClick={() => setTab(k)}
            >
              {t(`dashboard.tabs.${k}`)}
            </Button>
          ))}
        </div>
      </div>

      <div id="dash-filtered" role="tabpanel" aria-labelledby={`dash-tab-${tab}`}>
        {tab === 'history' ? (
          <section aria-labelledby="dash-history" className="flex flex-col gap-2">
            <h2 id="dash-history" className="text-xl font-semibold">
              {t('dashboard.tabs.history')}
            </h2>
            {dash.history.length === 0 ? (
              <p className="text-muted">{t('dashboard.emptyTab')}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {dash.history.map((i) => reminderRow(i, `history-${i.reminderId}-${i.at}-${i.logId ?? ''}`, false))}
              </ul>
            )}
          </section>
        ) : (
          section('dash-today', t('dashboard.today'), dash.today[tab], t('dashboard.nothing'))
        )}
      </div>

      {/* DEC-62: events and reminders of the next 7 days, with the same filter; History shows Mine. */}
      <CollapsibleSection
        id="dash-upcoming"
        title={t('dashboard.next7')}
        storageKey="dashNext7"
        defaultOpen
        headingClassName="text-xl font-semibold"
      >
        {upcoming.length === 0 ? (
          <p className="text-muted">{t('dashboard.nothingNext7')}</p>
        ) : (
          <ul className="flex flex-col gap-2">{upcoming.map(dashRow)}</ul>
        )}
      </CollapsibleSection>

      {/* DEC-34: shown once something is done; an empty "Done (0)" said nothing. */}
      {dash.done.length > 0 ? (
        <details className="rounded-lg border-2 border-border p-3">
          <summary className="cursor-pointer font-semibold">{t('dashboard.done', { count: dash.done.length })}</summary>
          <div className="mt-3 flex flex-col gap-3">
            {dash.done.length === 0 ? (
              <p className="text-muted">{t('dashboard.doneEmpty')}</p>
            ) : (
              <>
                <ul className="flex flex-col gap-2">{dash.done.map((i) => reminderRow(i, `done-${i.reminderId}`, false))}</ul>
                <Button variant="secondary" className="self-start" onClick={() => setClearing(true)}>
                  {t('dashboard.clearDone')}
                </Button>
              </>
            )}
            <p className="text-sm text-muted">{t('dashboard.doneHint')}</p>
          </div>
        </details>
      ) : null}

      <ConfirmDialog
        open={clearing}
        onOpenChange={setClearing}
        title={t('dashboard.clearTitle')}
        body={t('dashboard.clearBody')}
        confirmLabel={t('dashboard.clearDone')}
        busy={busyClear}
        onConfirm={() => {
          setBusyClear(true);
          void clearDone()
            .then(refresh)
            .catch((e) => toast.error(toAppError(e).message))
            .finally(() => {
              setBusyClear(false);
              setClearing(false);
            });
        }}
      />

      <Sheet
        open={sheet !== null}
        onOpenChange={(o) => !o && setSheet(null)}
        title={
          sheet === 'event'
            ? t('calendar.form.newTitle')
            : typeof sheet === 'object' && sheet
              ? t('reminders.form.editTitle')
              : t('reminders.form.newTitle')
        }
      >
        {sheet === 'reminder' ? <ReminderForm reminder={null} onSaved={() => setSheet(null)} /> : null}
        {sheet === 'event' ? <EventForm event={null} timeZone={me.timeZone} onSaved={() => setSheet(null)} /> : null}
        {typeof sheet === 'object' && sheet ? <ReminderForm reminder={sheet.edit} onSaved={() => setSheet(null)} /> : null}
      </Sheet>
    </div>
  );
}
