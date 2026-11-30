import { expandEvents, type EventRow } from '@/features/calendar/expand';

const base: EventRow = {
  id: 'e1',
  family_id: 'f',
  title: 'Swimming',
  description: '',
  place: '',
  all_day: false,
  starts_at: '2026-12-01T10:00:00Z',
  ends_at: '2026-12-01T11:00:00Z',
  start_date: null,
  end_date: null,
  category: 'family',
  repeat: 'weekly',
  reminder_minutes: null,
  everyone: true,
  source: 'manual',
  created_by: 'u1',
  time_zone: 'Asia/Kuala_Lumpur',
  created_at: '2026-11-30T00:00:00Z',
  updated_at: '2026-11-30T00:00:00Z',
  event_participants: [],
};

describe('expandEvents', () => {
  it('turns a weekly timed event into one instance a week', () => {
    const out = expandEvents([base], { from: '2026-12-01', to: '2026-12-15' }, 'Asia/Kuala_Lumpur');
    expect(out.map((i) => i.start)).toEqual([
      '2026-12-01T10:00:00.000Z',
      '2026-12-08T10:00:00.000Z',
    ]);
    expect(out[0]!.end).toBe('2026-12-01T11:00:00.000Z');
  });

  it('gives a multi-day all-day event an exclusive end date', () => {
    const ev: EventRow = {
      ...base,
      id: 'e2',
      all_day: true,
      starts_at: null,
      ends_at: null,
      start_date: '2026-12-05',
      end_date: '2026-12-06',
      repeat: 'none',
    };
    const out = expandEvents([ev], { from: '2026-12-01', to: '2026-12-31' }, 'Asia/Kuala_Lumpur');
    expect(out).toEqual([
      expect.objectContaining({
        eventId: 'e2',
        allDay: true,
        start: '2026-12-05',
        end: '2026-12-07',
      }),
    ]);
  });

  it('includes a multi-day event that started before the range', () => {
    const ev: EventRow = {
      ...base,
      id: 'e3',
      all_day: true,
      starts_at: null,
      ends_at: null,
      start_date: '2026-11-30',
      end_date: '2026-12-02',
      repeat: 'none',
    };
    const out = expandEvents([ev], { from: '2026-12-01', to: '2026-12-31' }, 'Asia/Kuala_Lumpur');
    expect(out).toHaveLength(1);
  });

  it('sorts instances by start', () => {
    const allDay: EventRow = {
      ...base,
      id: 'a',
      all_day: true,
      starts_at: null,
      ends_at: null,
      start_date: '2026-12-08',
      repeat: 'none',
    };
    const out = expandEvents(
      [base, allDay],
      { from: '2026-12-07', to: '2026-12-09' },
      'Asia/Kuala_Lumpur',
    );
    expect(out.map((i) => i.eventId)).toEqual(['a', 'e1']);
  });
});
