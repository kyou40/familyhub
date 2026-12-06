import { describe, expect, it } from 'vitest';
import { buildAgenda, reminderVisibleTo, type AgendaEvent, type AgendaReminder } from '@shared/ai/agenda';

const TZ = 'Asia/Kuala_Lumpur';
// Sunday 6 December 2026, 10:00 in Kuala Lumpur.
const NOW = new Date('2026-12-06T02:00:00Z');
const names = { 'u-mum': 'Mum', 'u-dad': 'Dad', 'u-adam': 'Adam' };

const event = (e: Partial<AgendaEvent>): AgendaEvent => ({
  title: 'Event',
  place: '',
  all_day: false,
  starts_at: null,
  start_date: null,
  end_date: null,
  repeat: 'none',
  time_zone: TZ,
  everyone: true,
  participants: [],
  ...e,
});
const reminder = (r: Partial<AgendaReminder>): AgendaReminder => ({
  title: 'Reminder',
  starts_at: '2026-12-07T01:00:00Z',
  time_zone: TZ,
  repeat_rule: null,
  end_date: null,
  for_user_id: 'u-mum',
  created_by: 'u-mum',
  alert_user_id: null,
  visibility: 'private',
  ...r,
});
const agenda = (events: AgendaEvent[], reminders: AgendaReminder[], userId = 'u-dad') =>
  buildAgenda({ events, reminders, userId, now: NOW, tz: TZ, days: 31, names });

describe('reminderVisibleTo (the same rule as can_read_reminder)', () => {
  it('shows a reminder to the person it is for, its creator, the one it alerts, and everyone when shared', () => {
    expect(reminderVisibleTo(reminder({}), 'u-mum')).toBe(true);
    expect(reminderVisibleTo(reminder({}), 'u-dad')).toBe(false);
    expect(reminderVisibleTo(reminder({ created_by: 'u-dad' }), 'u-dad')).toBe(true);
    expect(reminderVisibleTo(reminder({ alert_user_id: 'u-dad' }), 'u-dad')).toBe(true);
    expect(reminderVisibleTo(reminder({ visibility: 'everyone' }), 'u-dad')).toBe(true);
  });
});

describe('buildAgenda (DEC-35: what @AI can see)', () => {
  it('lists timed and all-day events in order, with weekday, time, place and who', () => {
    const items = agenda(
      [
        event({ title: 'Dinner at Gran', starts_at: '2026-12-12T11:00:00Z', place: "Gran's house" }),
        event({ title: 'Sports day', all_day: true, start_date: '2026-12-08', end_date: '2026-12-09', everyone: false, participants: ['u-adam'] }),
      ],
      [],
    );
    expect(items).toEqual([
      { date: '2026-12-08', weekday: 'Tuesday', time: null, until: '2026-12-09', kind: 'event', title: 'Sports day', who: 'Adam' },
      { date: '2026-12-12', weekday: 'Saturday', time: '19:00', kind: 'event', title: 'Dinner at Gran', place: "Gran's house", who: 'everyone' },
    ]);
  });

  it('repeats weekly events inside the window and leaves out past ones', () => {
    const items = agenda(
      [
        event({ title: 'Swimming', starts_at: '2026-11-28T01:00:00Z', repeat: 'weekly' }),
        event({ title: 'Old party', starts_at: '2026-12-01T10:00:00Z' }),
      ],
      [],
    );
    expect(items.map((i) => `${i.date} ${i.title}`)).toEqual([
      '2026-12-12 Swimming',
      '2026-12-19 Swimming',
      '2026-12-26 Swimming',
      '2027-01-02 Swimming',
    ]);
  });

  it("keeps earlier today's items so 'what is on today' is complete", () => {
    const items = agenda([event({ title: 'Breakfast', starts_at: '2026-12-06T00:30:00Z' })], []);
    expect(items[0]).toMatchObject({ date: '2026-12-06', time: '08:30', title: 'Breakfast' });
  });

  it('has only the reminders the asker may see', () => {
    const items = agenda([], [reminder({ title: 'Mum private' }), reminder({ title: 'Shared bill', visibility: 'everyone' })]);
    expect(items.map((i) => i.title)).toEqual(['Shared bill']);
    expect(items[0]).toMatchObject({ kind: 'reminder', date: '2026-12-07', time: '09:00', who: 'Mum' });
  });

  it('shows a daily reminder once, as repeating', () => {
    const items = agenda([], [reminder({ title: 'Vitamins', for_user_id: 'u-dad', repeat_rule: { type: 'daily' } })]);
    expect(items).toEqual([
      { date: '2026-12-07', weekday: 'Monday', time: '09:00', kind: 'reminder', title: 'Vitamins', who: 'Dad', repeats: 'every day' },
    ]);
  });

  it('stops at the limit', () => {
    const many = Array.from({ length: 80 }, (_, i) => event({ title: `E${i}`, all_day: true, start_date: '2026-12-10' }));
    expect(buildAgenda({ events: many, reminders: [], userId: 'u-dad', now: NOW, tz: TZ, days: 31, names, limit: 50 })).toHaveLength(50);
  });
});
