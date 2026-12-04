// Sticky notes torn off the Home reminders panel (DEC-21). Tearing off hides that one
// occurrence: on this device, and for a reminder everyone can see also on every
// member's panel (DEC-31, stored in reminder_tear_offs). The reminder, its alerts and
// the Dashboard are unchanged, and the next occurrence is a new note.
import type { ReminderItem } from './selectors';

const STORE = 'fh.tornNotes';
const KEEP_MS = 8 * 86_400_000; // the panel looks 8 days back at most

export type TornMap = Record<string, number>; // note key → when it was torn off (ms)

export const noteKey = (item: Pick<ReminderItem, 'reminderId' | 'at'>) => `${item.reminderId}@${item.at}`;

export function prune(map: TornMap, now: number): TornMap {
  const out: TornMap = {};
  for (const [k, at] of Object.entries(map)) if (now - at < KEEP_MS) out[k] = at;
  return out;
}

export function loadTorn(now = Date.now()): TornMap {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? '{}') as unknown;
    return raw && typeof raw === 'object' ? prune(raw as TornMap, now) : {};
  } catch {
    return {};
  }
}

export function saveTorn(map: TornMap): void {
  try {
    localStorage.setItem(STORE, JSON.stringify(map));
  } catch {
    // Private mode or full storage: the note simply comes back after a reload.
  }
}

/** Swipe result: the note is torn off once it travels far enough along its axis. */
export function swipeOutcome(
  delta: { dx: number; dy: number },
  axis: 'x' | 'y',
  size: number,
): 'tear' | 'snap-back' {
  const along = axis === 'x' ? Math.abs(delta.dx) : -delta.dy; // the strip tears upwards
  const threshold = Math.max(60, size * 0.35);
  return along >= threshold ? 'tear' : 'snap-back';
}

const COLORS = ['lemon', 'mint', 'peach', 'lavender', 'pistachio'] as const;
export type NoteColor = 'rose' | 'sky' | (typeof COLORS)[number];

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Medication notes are rose, appointments sky; others get a steady pastel per reminder. */
export function noteStyle(item: Pick<ReminderItem, 'reminderId' | 'category'>): {
  color: NoteColor;
  tilt: number;
} {
  const h = hash(item.reminderId);
  const color: NoteColor =
    item.category === 'medication' ? 'rose' : item.category === 'appointment' ? 'sky' : COLORS[h % COLORS.length]!;
  const tilt = ((h % 7) - 3) * 0.5; // -1.5° to 1.5°
  return { color, tilt };
}
