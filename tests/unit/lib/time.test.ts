import { describeDate, localDate } from '@/lib/time';

describe('time helpers', () => {
  it('localDate gives the calendar date in the member time zone', () => {
    expect(localDate('2026-11-30T17:30:00Z', 'Asia/Kuala_Lumpur')).toBe('2026-12-01');
    expect(localDate('2026-11-30T15:30:00Z', 'Asia/Kuala_Lumpur')).toBe('2026-11-30');
  });
  it('describeDate states a date in words', () => {
    expect(describeDate('2026-12-05')).toBe('Saturday 5 December');
  });
});
