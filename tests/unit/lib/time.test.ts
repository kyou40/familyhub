import { describeDate, formatTime, formatWhen, localDate } from '@/lib/time';

describe('time helpers', () => {
  it('localDate gives the calendar date in the member time zone', () => {
    expect(localDate('2026-11-30T17:30:00Z', 'Asia/Kuala_Lumpur')).toBe('2026-12-01');
    expect(localDate('2026-11-30T15:30:00Z', 'Asia/Kuala_Lumpur')).toBe('2026-11-30');
  });
  it('describeDate states a date in words', () => {
    expect(describeDate('2026-12-05')).toBe('Saturday 5 December');
  });
});

describe('formatWhen (DEC-62)', () => {
  const tz = 'Asia/Kuala_Lumpur';
  const now = new Date('2026-12-08T02:00:00Z'); // 10:00 on Tue 8 Dec in KL
  it('shows only the time for today', () => {
    expect(formatWhen('2026-12-08T07:00:00Z', tz, now)).toBe(formatTime('2026-12-08T07:00:00Z', tz));
  });
  it('adds the day for another day', () => {
    const s = formatWhen('2026-12-08T19:00:00Z', tz, now); // 3:00 on Wed 9 Dec in KL
    expect(s).toMatch(/Wed/);
    expect(s).toMatch(/9/);
    expect(s).toMatch(/3:00|03:00/);
  });
});
