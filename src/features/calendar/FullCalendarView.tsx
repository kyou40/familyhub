import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import { formatInTimeZone } from 'date-fns-tz';
import { CATEGORY_META } from './categories';
import type { EventInstance } from './expand';

function wallClock(iso: string, tz: string): string {
  return formatInTimeZone(new Date(iso), tz, "yyyy-MM-dd'T'HH:mm:ss");
}

/** Month and week views, loaded on demand (NFR-02). */
export default function FullCalendarView({
  view,
  instances,
  timeZone,
  onOpen,
  onDateClick,
  onRangeChange,
}: {
  view: 'month' | 'week';
  instances: EventInstance[];
  timeZone: string;
  onOpen: (i: EventInstance) => void;
  onDateClick: (date: string) => void;
  onRangeChange: (from: string, to: string) => void;
}) {
  const byKey = new Map(instances.map((i) => [i.key, i]));
  return (
    <div className="fh-calendar rounded-lg bg-surface p-2">
      <FullCalendar
        key={view}
        plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
        initialView={view === 'month' ? 'dayGridMonth' : 'timeGridWeek'}
        // Named zones need a plugin, so events are given as the member's wall-clock
        // times and the calendar shows them as-is in "UTC".
        timeZone="UTC"
        now={() => wallClock(new Date().toISOString(), timeZone)}
        height="auto"
        firstDay={1}
        // Every event in a month looks the same, dot, time and title, whether it was typed
        // in the form or added by the AI, timed or all-day (DEC-26).
        eventDisplay={view === 'month' ? 'list-item' : 'auto'}
        headerToolbar={{ left: 'prev,next today', center: 'title', right: '' }}
        events={instances.map((i) => ({
          id: i.key,
          title: i.title,
          start: i.allDay ? i.start : wallClock(i.start, timeZone),
          end: i.end ? (i.allDay ? i.end : wallClock(i.end, timeZone)) : undefined,
          allDay: i.allDay,
          backgroundColor: CATEGORY_META[i.category].bg,
          borderColor: CATEGORY_META[i.category].color,
          textColor: '#1F2933',
        }))}
        eventClick={(arg) => {
          const i = byKey.get(arg.event.id);
          if (i) onOpen(i);
        }}
        dateClick={(arg) => onDateClick(arg.dateStr.slice(0, 10))}
        datesSet={(arg) => onRangeChange(arg.startStr.slice(0, 10), arg.endStr.slice(0, 10))}
      />
    </div>
  );
}
