import { eventFormSchema, toEventPayload } from '@/features/calendar/schema';

const valid = {
  title: 'Dinner',
  all_day: false,
  date: '2026-12-05',
  start_time: '19:00',
  end_time: '21:00',
  end_date: '',
  place: '',
  description: '',
  category: 'family' as const,
  repeat: 'none' as const,
  reminder_minutes: '' as const,
  participants: [] as string[],
};

describe('eventFormSchema (D.5 validation)', () => {
  it('accepts a timed event', () => expect(eventFormSchema.safeParse(valid).success).toBe(true));
  it('rejects a 121-character title', () =>
    expect(eventFormSchema.safeParse({ ...valid, title: 'x'.repeat(121) }).success).toBe(false));
  it('rejects an end before the start', () =>
    expect(eventFormSchema.safeParse({ ...valid, end_time: '18:00' }).success).toBe(false));
  it('builds a UTC payload from local date and time', () => {
    const p = toEventPayload(eventFormSchema.parse(valid), 'Asia/Kuala_Lumpur');
    expect(p).toMatchObject({
      all_day: false,
      starts_at: '2026-12-05T11:00:00.000Z',
      ends_at: '2026-12-05T13:00:00.000Z',
    });
  });
  it('builds an all-day payload with dates', () => {
    const p = toEventPayload(
      eventFormSchema.parse({ ...valid, all_day: true, end_date: '2026-12-06' }),
      'Asia/Kuala_Lumpur',
    );
    expect(p).toMatchObject({
      all_day: true,
      start_date: '2026-12-05',
      end_date: '2026-12-06',
      starts_at: null,
    });
  });
});
