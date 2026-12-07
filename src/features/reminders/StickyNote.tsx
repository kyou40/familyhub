import { useCallback, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { rpc } from '@/lib/rpc';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatTime, formatWhen } from '@/lib/time';
import type { ReminderItem } from './selectors';
import { loadTorn, noteKey, noteStyle, saveTorn, swipeOutcome, type NoteColor } from './tornNotes';

const BG: Record<NoteColor, string> = {
  rose: 'bg-macaron-rose',
  sky: 'bg-macaron-sky',
  lemon: 'bg-macaron-lemon',
  mint: 'bg-macaron-mint',
  peach: 'bg-macaron-peach',
  lavender: 'bg-macaron-lavender',
  pistachio: 'bg-macaron-pistachio',
};

// DEC-39: an Upcoming note of your own records Done too, so it does not turn Missed later.
const TICKABLE = new Set<ReminderItem['status']>(['upcoming', 'due', 'overdue', 'missed']);

/**
 * Torn-off notes (DEC-21, DEC-25, DEC-31): a reminder everyone can see comes off every
 * member's panel, live; a private one only on this device. No pop-up confirms it.
 */
export function useTornNotes() {
  const queryClient = useQueryClient();
  const [torn, setTorn] = useState(() => loadTorn());
  const shared = useQuery({
    queryKey: ['reminder_tear_offs'],
    queryFn: async () => {
      const { data } = await supabase.from('reminder_tear_offs').select('reminder_id, occurrence_at');
      return (data ?? []) as { reminder_id: string; occurrence_at: string }[];
    },
  });
  const sharedKeys = useMemo(
    () => new Set((shared.data ?? []).map((r) => noteKey({ reminderId: r.reminder_id, at: new Date(r.occurrence_at).toISOString() }))),
    [shared.data],
  );
  const tear = useCallback(
    (item: ReminderItem) => {
      const key = noteKey(item);
      setTorn((prev) => {
        const next = { ...prev, [key]: Date.now() };
        saveTorn(next);
        return next;
      });
      if (item.visibility === 'everyone') {
        void rpc('tear_off_reminder', { p_reminder: item.reminderId, p_at: item.at })
          .then(() => queryClient.invalidateQueries({ queryKey: ['reminder_tear_offs'] }))
          .catch(() => undefined);
      }
    },
    [queryClient],
  );
  /** Swiped off: on this device, or (for a reminder everyone sees) by anyone (DEC-49: the Dashboard's Today too). */
  const isTorn = useCallback(
    (i: Pick<ReminderItem, 'reminderId' | 'at'>) =>
      Boolean(torn[noteKey(i)]) || sharedKeys.has(noteKey({ reminderId: i.reminderId, at: new Date(i.at).toISOString() })),
    [torn, sharedKeys],
  );
  const visible = useCallback((items: ReminderItem[]) => items.filter((i) => !isTorn(i)), [isTorn]);
  return { tear, visible, isTorn };
}

/**
 * A reminder as a sticky note (DEC-25): no tick box. Swiping it away (or the tear-off
 * button) takes it off the panel; on your own reminder, due or later today, it also records Done
 * (Taken for Medication), so the family sees it was handled.
 */
export function StickyNote({
  item,
  meId,
  timeZone,
  names,
  act,
  axis = 'x',
  onTear,
  className,
}: {
  item: ReminderItem;
  meId: string;
  timeZone: string;
  names: Record<string, string>;
  /** Resolves false when the action was not recorded (for example offline). */
  act: (item: ReminderItem, action: 'done' | 'skip') => Promise<boolean>;
  /** 'x' tears sideways (side panel); 'y' tears upwards (the phone strip scrolls sideways). */
  axis?: 'x' | 'y';
  onTear: (item: ReminderItem) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const { color, tilt } = noteStyle(item);
  const ref = useRef<HTMLLIElement>(null);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const [drag, setDrag] = useState({ dx: 0, dy: 0 });
  const [leaving, setLeaving] = useState(false);

  const mine = item.forUserId === meId;
  const canTick = mine && TICKABLE.has(item.status);
  const done = item.status === 'done';
  const doneLabel = item.category === 'medication' ? t('reminders.taken') : t('reminders.done');
  const tearLabel = canTick
    ? t('reminders.note.tearDone', { status: doneLabel, title: item.title })
    : t('reminders.note.tearOff', { title: item.title });
  const statusLabel = done && item.late ? t('reminders.doneLate') : t(`reminders.status.${item.status}`);
  const name = (id: string) => names[id] ?? t('common.formerMember');

  // Your own due note records Done as it goes; if that fails it comes back (review M4).
  const tearOff = async () => {
    setLeaving(true);
    const animation = new Promise((resolve) => window.setTimeout(resolve, 220));
    if (canTick && !(await act(item, 'done'))) {
      setLeaving(false);
      setDrag({ dx: 0, dy: 0 });
      return;
    }
    await animation;
    onTear(item);
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLLIElement>) => {
    if ((e.target as HTMLElement).closest('button, input, a, label')) return;
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLLIElement>) => {
    if (!start.current || start.current.id !== e.pointerId) return;
    const dx = e.clientX - start.current.x;
    const dy = e.clientY - start.current.y;
    setDrag(axis === 'x' ? { dx, dy: 0 } : { dx: 0, dy: Math.min(0, dy) });
  };
  const onPointerEnd = (e: ReactPointerEvent<HTMLLIElement>) => {
    if (!start.current || start.current.id !== e.pointerId) return;
    start.current = null;
    const rect = ref.current?.getBoundingClientRect();
    const size = axis === 'x' ? (rect?.width ?? 200) : (rect?.height ?? 120);
    if (swipeOutcome(drag, axis, size) === 'tear') void tearOff();
    else setDrag({ dx: 0, dy: 0 });
  };

  const off = leaving
    ? axis === 'x'
      ? `translateX(${drag.dx < 0 ? -140 : 140}%) rotate(${drag.dx < 0 ? -12 : 12}deg)`
      : 'translateY(-140%) rotate(-8deg)'
    : `translate(${drag.dx}px, ${drag.dy}px) rotate(${tilt + drag.dx / 30}deg)`;

  return (
    <li
      ref={ref}
      className={cn(
        'relative flex select-none flex-col gap-1 rounded-sm p-3 pt-4 text-text shadow-md',
        axis === 'x' ? 'touch-pan-y' : 'touch-pan-x',
        BG[color],
        leaving ? 'opacity-0 transition-all duration-200' : drag.dx || drag.dy ? '' : 'transition-transform duration-200',
        done && 'opacity-80',
        className,
      )}
      style={{ transform: off }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
    >
      {/* A strip of tape across the top edge. */}
      <span aria-hidden className="absolute -top-2 left-1/2 h-4 w-14 -translate-x-1/2 rotate-[-2deg] bg-white/70 shadow-sm" />
      <button
        type="button"
        onClick={() => void tearOff()}
        aria-label={tearLabel}
        title={t('reminders.note.tearOffShort')}
        className="absolute right-0.5 top-0.5 flex min-h-touch min-w-touch items-center justify-center rounded-full text-muted hover:bg-black/5 hover:text-text"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
      <div className="flex items-start gap-2 pr-8">
        <span className={cn('min-w-0 break-words font-semibold leading-snug', done && 'line-through decoration-2')}>
          {item.title}
        </span>
      </div>
      <p className="text-sm">
        <time dateTime={item.at}>{formatWhen(item.at, timeZone)}</time>
        {!mine ? <> · {t('reminders.forWhom', { name: name(item.forUserId) })}</> : null}
      </p>
      {item.status !== 'upcoming' ? (
        <p className={cn('text-sm', item.status === 'overdue' || item.status === 'missed' ? 'font-semibold text-danger' : 'text-muted')}>
          {item.actedBy && !mine
            ? t('reminders.actedBy', {
                status: statusLabel,
                name: name(item.actedBy),
                time: item.actedAt ? formatTime(item.actedAt, timeZone) : '',
              })
            : item.actedAt
              ? t('reminders.statusAt', { status: statusLabel, time: formatTime(item.actedAt, timeZone) })
              : statusLabel}
        </p>
      ) : null}
    </li>
  );
}
