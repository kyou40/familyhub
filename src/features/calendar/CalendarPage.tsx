import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { formatInTimeZone } from 'date-fns-tz';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select-field';
import { Sheet } from '@/components/ui/sheet';
import { useMe } from '@/features/auth/SessionContext';
import { QuickAddBox } from '@/features/ai/QuickAddBox';
import { addLocalDays } from '@shared/recurrence';
import { useEvents } from './api';
import { AgendaView } from './AgendaView';
import { CATEGORIES } from './categories';
import { EventDetails } from './EventDetails';
import { EventForm } from './EventForm';
import { expandEvents, type Category, type EventInstance, type EventRow } from './expand';
import type { EventFormValues } from './schema';

const FullCalendarView = lazy(() => import('./FullCalendarView'));

type View = 'agenda' | 'week' | 'month';
const VIEW_KEY = 'fh.calView';

/** Agenda on phones and for extra large text, week on tablets, month on desktop (F.6). */
export function defaultView(width: number, textSize: string): View {
  const saved = localStorage.getItem(VIEW_KEY) as View | null;
  if (saved === 'agenda' || saved === 'week' || saved === 'month') return saved;
  if (textSize === 'xlarge' || width < 640) return 'agenda';
  return width < 1024 ? 'week' : 'month';
}

type Panel =
  | { kind: 'new'; date?: string; initial?: Partial<EventFormValues>; source?: 'ai_quick_add' }
  | { kind: 'details'; instance: EventInstance }
  | { kind: 'edit'; event: EventRow }
  | null;

export function CalendarPage({ top }: { top?: ReactNode }) {
  const { t } = useTranslation();
  const me = useMe();
  const events = useEvents();
  const [view, setView] = useState<View>(() => defaultView(window.innerWidth, me.textSize));
  const [category, setCategory] = useState<Category | ''>('');
  const [panel, setPanel] = useState<Panel>(null);
  const [params, setParams] = useSearchParams();
  const [gone, setGone] = useState(false);
  const today = formatInTimeZone(new Date(), me.timeZone, 'yyyy-MM-dd');
  const [range, setRange] = useState({
    from: addLocalDays(today, -7),
    to: addLocalDays(today, 42),
  });

  const chooseView = (v: View) => {
    localStorage.setItem(VIEW_KEY, v);
    setView(v);
  };

  const filtered = useMemo(
    () => (events.data ?? []).filter((e) => !category || e.category === category),
    [events.data, category],
  );
  const agenda = useMemo(
    () => expandEvents(filtered, { from: today, to: addLocalDays(today, 60) }, me.timeZone),
    [filtered, today, me.timeZone],
  );
  const visible = useMemo(
    () => expandEvents(filtered, range, me.timeZone),
    [filtered, range, me.timeZone],
  );

  // Opened from a notification: show that event, or say it was deleted.
  const linked = params.get('event');
  useEffect(() => {
    if (!linked || !events.data) return;
    const instance = agenda.find((i) => i.event.id === linked) ?? visible.find((i) => i.event.id === linked);
    const exists = events.data.some((e) => e.id === linked);
    if (instance) setPanel({ kind: 'details', instance });
    setGone(!exists);
    if (exists) setParams({}, { replace: true });
  }, [linked, events.data, agenda, visible, setParams]);

  const addButton = (
    <Button onClick={() => setPanel({ kind: 'new' })}>
      <Plus className="h-5 w-5" aria-hidden />
      {t('calendar.add')}
    </Button>
  );

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">{t('calendar.title')}</h1>
        {addButton}
      </div>
      {gone ? (
        <p role="status" className="rounded-lg border-2 border-border p-3">
          {t('notifications.gone')}
        </p>
      ) : null}
      {top ?? (
        <QuickAddBox
          onOpenForm={(initial) => setPanel({ kind: 'new', initial, source: 'ai_quick_add' })}
        />
      )}
      <div className="flex flex-wrap items-end gap-3">
        <div role="group" aria-label={t('calendar.views.label')} className="flex flex-wrap gap-1">
          {(['agenda', 'week', 'month'] as const).map((v) => (
            <Button
              key={v}
              size="sm"
              variant={view === v ? 'primary' : 'secondary'}
              aria-pressed={view === v}
              onClick={() => chooseView(v)}
            >
              {t(`calendar.views.${v}`)}
            </Button>
          ))}
        </div>
        <SelectField
          label={t('calendar.filter')}
          className="min-w-[12rem]"
          value={category}
          onChange={(e) => setCategory(e.target.value as Category | '')}
          options={[
            { value: '', label: t('calendar.allCategories') },
            ...CATEGORIES.map((c) => ({ value: c, label: t(`calendar.categories.${c}`) })),
          ]}
        />
      </div>

      {view === 'agenda' ? (
        <AgendaView
          instances={agenda}
          timeZone={me.timeZone}
          onOpen={(instance) => setPanel({ kind: 'details', instance })}
          emptyAction={addButton}
        />
      ) : (
        <Suspense fallback={<p role="status">{t('common.loading')}</p>}>
          <FullCalendarView
            view={view}
            instances={visible}
            timeZone={me.timeZone}
            onOpen={(instance) => setPanel({ kind: 'details', instance })}
            onDateClick={(date) => setPanel({ kind: 'new', date })}
            onRangeChange={(from, to) =>
              setRange((r) => (r.from === from && r.to === to ? r : { from, to }))
            }
          />
        </Suspense>
      )}

      <Sheet
        open={panel !== null}
        onOpenChange={(o) => !o && setPanel(null)}
        title={
          panel?.kind === 'details'
            ? panel.instance.title
            : panel?.kind === 'edit'
              ? t('calendar.form.editTitle')
              : t('calendar.form.newTitle')
        }
      >
        {panel?.kind === 'details' ? (
          <EventDetails
            instance={panel.instance}
            meId={me.id}
            timeZone={me.timeZone}
            onEdit={() => setPanel({ kind: 'edit', event: panel.instance.event })}
            onClose={() => setPanel(null)}
          />
        ) : panel?.kind === 'edit' ? (
          <EventForm event={panel.event} timeZone={me.timeZone} onSaved={() => setPanel(null)} />
        ) : panel?.kind === 'new' ? (
          <EventForm
            event={null}
            initial={panel.initial ?? (panel.date ? { date: panel.date } : undefined)}
            source={panel.source}
            timeZone={me.timeZone}
            onSaved={() => setPanel(null)}
          />
        ) : null}
      </Sheet>
    </div>
  );
}
