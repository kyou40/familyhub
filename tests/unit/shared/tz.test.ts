import { formatInTimeZone as libFormat, fromZonedTime as libFromZoned } from 'date-fns-tz';
import { formatInTimeZone, fromZonedTime, zoneOr } from '@shared/tz';

// The app's own time-zone helpers must agree with date-fns-tz, which they replace on the
// first screen. Zones with daylight saving, half-hour and 45-minute offsets, and the date line.
const ZONES = [
  'Asia/Kuala_Lumpur',
  'UTC',
  'Europe/London',
  'America/New_York',
  'America/Sao_Paulo',
  'Australia/Adelaide',
  'Australia/Lord_Howe',
  'Asia/Kathmandu',
  'Asia/Kolkata',
  'Pacific/Chatham',
  'Pacific/Kiritimati',
  'Pacific/Pago_Pago',
];
const PATTERNS = ['yyyy-MM-dd', 'HH:mm', 'HH', 'HH:mm:ss', "yyyy-MM-dd'T'HH:mm:ss"];

/** Every 7 hours 13 minutes through two years, so every hour and DST switch is crossed. */
function instants(): Date[] {
  const out: Date[] = [];
  for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2028, 0, 1); t += (7 * 60 + 13) * 60_000) out.push(new Date(t));
  out.push(new Date('2026-12-31T23:59:59Z'), new Date('2027-01-01T00:00:00Z'), new Date('2028-02-29T12:00:00Z'));
  return out;
}

describe('formatInTimeZone (app helper)', () => {
  it.each(ZONES)('matches date-fns-tz in %s', (tz) => {
    for (const d of instants()) {
      for (const p of PATTERNS) expect(formatInTimeZone(d, tz, p)).toBe(libFormat(d, tz, p));
    }
  });

  it('accepts a string or a number as the instant', () => {
    expect(formatInTimeZone('2026-12-06T16:30:00Z', 'Asia/Kuala_Lumpur', 'yyyy-MM-dd HH:mm')).toBe('2026-12-07 00:30');
    expect(formatInTimeZone(Date.UTC(2026, 11, 6, 16, 30), 'UTC', 'HH:mm')).toBe('16:30');
  });

  it('rejects a pattern it does not support, rather than printing it wrong', () => {
    expect(() => formatInTimeZone(new Date(), 'UTC', 'EEEE d MMMM')).toThrow();
  });
});

describe('fromZonedTime (app helper)', () => {
  it.each(ZONES)('matches date-fns-tz in %s, including times skipped or repeated by DST', (tz) => {
    for (let day = 0; day < 731; day += 1) {
      const date = new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10);
      for (const time of ['00:00:00', '01:30:00', '02:00:00', '02:30:00', '03:00:00', '12:00:00', '23:59:00']) {
        const wall = `${date}T${time}`;
        const ours = fromZonedTime(wall, tz);
        const lib = libFromZoned(wall, tz);
        if (ours.getTime() !== lib.getTime()) {
          // Only where clocks go back and this wall time happens twice: date-fns-tz's pick
          // then depends on the computer's own zone; ours is always the first, like Temporal.
          expect(libFormat(ours, tz, "yyyy-MM-dd'T'HH:mm:ss"), `${tz} ${wall}`).toBe(wall);
          expect(libFormat(lib, tz, "yyyy-MM-dd'T'HH:mm:ss"), `${tz} ${wall}`).toBe(wall);
          expect(ours.getTime(), `${tz} ${wall}`).toBeLessThan(lib.getTime());
        }
      }
    }
  });

  it('accepts a time without seconds', () => {
    expect(fromZonedTime('2026-12-07T08:00', 'Asia/Kuala_Lumpur').toISOString()).toBe('2026-12-07T00:00:00.000Z');
  });
});

describe('dateWords without date-fns', () => {
  it('words every date of two years exactly as before', async () => {
    const { dateWords } = await import('@shared/ai/describe');
    for (let day = 0; day < 731; day += 1) {
      const date = new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10);
      expect(dateWords(date)).toBe(libFormat(new Date(`${date}T12:00:00Z`), 'UTC', 'EEEE d MMMM'));
    }
  });
});

describe('zoneOr (review M2: AI works in the time of the member it answers)', () => {
  it("keeps a member's own time zone", () => {
    expect(zoneOr('Europe/London')).toBe('Europe/London');
    expect(zoneOr('Asia/Tokyo')).toBe('Asia/Tokyo');
  });
  it('falls back to Kuala Lumpur when there is none or it is not a real zone', () => {
    expect(zoneOr(null)).toBe('Asia/Kuala_Lumpur');
    expect(zoneOr('')).toBe('Asia/Kuala_Lumpur');
    expect(zoneOr('Not/AZone')).toBe('Asia/Kuala_Lumpur');
  });
});
