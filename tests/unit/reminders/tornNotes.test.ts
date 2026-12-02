import { beforeEach, describe, expect, it } from 'vitest';
import { loadTorn, noteKey, noteStyle, prune, saveTorn, swipeOutcome } from '@/features/reminders/tornNotes';

describe('torn sticky notes', () => {
  beforeEach(() => localStorage.clear());

  it('keys a note by reminder and occurrence time, so the next occurrence is a new note', () => {
    expect(noteKey({ reminderId: 'r1', at: '2026-12-02T01:00:00Z' })).toBe('r1@2026-12-02T01:00:00Z');
    expect(noteKey({ reminderId: 'r1', at: '2026-12-03T01:00:00Z' })).not.toBe(
      noteKey({ reminderId: 'r1', at: '2026-12-02T01:00:00Z' }),
    );
  });

  it('remembers torn notes and forgets them after 8 days', () => {
    const now = Date.parse('2026-12-10T00:00:00Z');
    saveTorn({ fresh: now - 86_400_000, old: now - 9 * 86_400_000 });
    expect(loadTorn(now)).toEqual({ fresh: now - 86_400_000 });
    expect(prune({ a: now }, now)).toEqual({ a: now });
  });

  it('survives broken storage', () => {
    localStorage.setItem('fh.tornNotes', '{nope');
    expect(loadTorn()).toEqual({});
  });

  it('tears off only after a long enough swipe along the note axis', () => {
    expect(swipeOutcome({ dx: 30, dy: 0 }, 'x', 200)).toBe('snap-back');
    expect(swipeOutcome({ dx: -80, dy: 0 }, 'x', 200)).toBe('tear');
    expect(swipeOutcome({ dx: 0, dy: 80 }, 'y', 120)).toBe('snap-back'); // the strip tears upwards
    expect(swipeOutcome({ dx: 0, dy: -80 }, 'y', 120)).toBe('tear');
  });

  it('colours medication rose and appointments sky, with a small steady tilt', () => {
    expect(noteStyle({ reminderId: 'a', category: 'medication' }).color).toBe('rose');
    expect(noteStyle({ reminderId: 'a', category: 'appointment' }).color).toBe('sky');
    const s = noteStyle({ reminderId: 'b', category: 'other' });
    expect(['lemon', 'mint', 'peach', 'lavender', 'pistachio']).toContain(s.color);
    expect(Math.abs(s.tilt)).toBeLessThanOrEqual(1.5);
    expect(noteStyle({ reminderId: 'b', category: 'other' })).toEqual(s);
  });
});
