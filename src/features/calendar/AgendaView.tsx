import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/feedback/EmptyState';
import { describeDate, formatTime, localDate } from '@/lib/time';
import { CATEGORY_META } from './categories';
import type { EventInstance } from './expand';

/** The next 60 days grouped by day (FR-054). Multi-day events show on each day. */
export function AgendaView({
  instances,
  timeZone,
  onOpen,
  emptyAction,
}: {
  instances: EventInstance[];
  timeZone: string;
  onOpen: (i: EventInstance) => void;
  emptyAction?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const byDay = new Map<string, EventInstance[]>();
  for (const i of instances) {
    const days: string[] = [];
    if (i.allDay) {
      let d = i.start;
      while (i.end && d < i.end) {
        days.push(d);
        const [y, m, dd] = d.split('-').map(Number);
        d = new Date(Date.UTC(y!, m! - 1, dd! + 1)).toISOString().slice(0, 10);
      }
      if (days.length === 0) days.push(i.start);
    } else {
      days.push(localDate(i.start, timeZone));
    }
    for (const day of days) byDay.set(day, [...(byDay.get(day) ?? []), i]);
  }
  const days = [...byDay.keys()].sort();

  if (days.length === 0) return <EmptyState message={t('calendar.empty')} action={emptyAction} />;

  return (
    <ol className="flex flex-col gap-4">
      {days.map((day) => (
        <li key={day}>
          <h2 className="mb-2 text-lg font-semibold">{describeDate(day)}</h2>
          <ul className="flex flex-col gap-2">
            {byDay.get(day)!.map((i) => {
              const meta = CATEGORY_META[i.category];
              const Icon = meta.icon;
              return (
                <li key={`${i.key}:${day}`}>
                  <button
                    type="button"
                    onClick={() => onOpen(i)}
                    className="flex min-h-touch w-full items-center gap-3 rounded-lg border-2 border-border bg-surface px-3 py-2 text-left hover:border-primary"
                  >
                    <span className="w-20 shrink-0 text-sm text-muted">
                      {i.allDay ? t('calendar.allDay') : formatTime(i.start, timeZone)}
                    </span>
                    <Icon className="h-5 w-5 shrink-0" style={{ color: meta.color }} aria-hidden />
                    <span className="flex-1">
                      <span className="block font-medium">{i.title}</span>
                      <span className="text-sm text-muted">
                        {t(`calendar.categories.${i.category}`)}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ol>
  );
}
