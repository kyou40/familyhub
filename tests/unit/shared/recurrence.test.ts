import { allDayOccurrencesBetween, eventRepeatToRule, occurrencesBetween } from '@shared/recurrence';
import { repeatRuleSchema } from '@shared/repeatRuleSchema';

const KL = 'Asia/Kuala_Lumpur';

describe('occurrencesBetween (FR-038)', () => {
  it('none returns only the start inside the window', () =>
    expect(
      occurrencesBetween({
        rule: null,
        startsAt: '2026-12-01T00:00:00Z',
        timeZone: KL,
        endDate: null,
        from: '2026-12-01T00:00:00Z',
        to: '2026-12-02T00:00:00Z',
      }),
    ).toEqual(['2026-12-01T00:00:00.000Z']));
  it('none outside the window is empty', () =>
    expect(
      occurrencesBetween({
        rule: null,
        startsAt: '2026-12-01T00:00:00Z',
        timeZone: KL,
        endDate: null,
        from: '2026-12-02T00:00:00Z',
        to: '2026-12-03T00:00:00Z',
      }),
    ).toEqual([]));
  it('daily', () =>
    expect(
      occurrencesBetween({
        rule: { type: 'daily' },
        startsAt: '2026-12-01T00:00:00Z',
        timeZone: KL,
        endDate: null,
        from: '2026-12-01T00:00:00Z',
        to: '2026-12-03T00:00:00Z',
      }),
    ).toEqual(['2026-12-01T00:00:00.000Z', '2026-12-02T00:00:00.000Z']));
  it('daily window far after the start', () =>
    expect(
      occurrencesBetween({
        rule: { type: 'daily' },
        startsAt: '2026-12-01T00:00:00Z',
        timeZone: KL,
        endDate: null,
        from: '2027-06-10T00:00:00Z',
        to: '2027-06-11T00:00:00Z',
      }),
    ).toEqual(['2027-06-10T00:00:00.000Z']));
  it('weekly on Mon and Wed', () =>
    expect(
      occurrencesBetween({
        rule: { type: 'weekly', days: [1, 3] },
        startsAt: '2026-12-01T00:00:00Z',
        timeZone: KL,
        endDate: null,
        from: '2026-12-01T00:00:00Z',
        to: '2026-12-08T00:00:00Z',
      }),
    ).toEqual(['2026-12-02T00:00:00.000Z', '2026-12-07T00:00:00.000Z']));
  it('monthly from the 31st clamps without drifting', () =>
    expect(
      occurrencesBetween({
        rule: { type: 'monthly' },
        startsAt: '2027-01-31T01:00:00Z',
        timeZone: KL,
        endDate: null,
        from: '2027-02-01T00:00:00Z',
        to: '2027-04-01T00:00:00Z',
      }),
    ).toEqual(['2027-02-28T01:00:00.000Z', '2027-03-31T01:00:00.000Z']));
  it('yearly 29 Feb falls on 28 Feb', () =>
    expect(
      occurrencesBetween({
        rule: { type: 'yearly' },
        startsAt: '2028-02-29T01:00:00Z',
        timeZone: KL,
        endDate: null,
        from: '2029-01-01T00:00:00Z',
        to: '2030-01-01T00:00:00Z',
      }),
    ).toEqual(['2029-02-28T01:00:00.000Z']));
  it('every 2 days', () =>
    expect(
      occurrencesBetween({
        rule: { type: 'interval', every_days: 2 },
        startsAt: '2026-12-01T00:00:00Z',
        timeZone: KL,
        endDate: null,
        from: '2026-12-01T00:00:00Z',
        to: '2026-12-06T00:00:00Z',
      }),
    ).toEqual([
      '2026-12-01T00:00:00.000Z',
      '2026-12-03T00:00:00.000Z',
      '2026-12-05T00:00:00.000Z',
    ]));
  it('end date is inclusive in local time', () =>
    expect(
      occurrencesBetween({
        rule: { type: 'daily' },
        startsAt: '2026-12-01T00:00:00Z',
        timeZone: KL,
        endDate: '2026-12-02',
        from: '2026-12-01T00:00:00Z',
        to: '2026-12-10T00:00:00Z',
      }),
    ).toHaveLength(2));
  it('keeps wall-clock across DST', () =>
    expect(
      occurrencesBetween({
        rule: { type: 'daily' },
        startsAt: '2027-03-27T08:00:00Z',
        timeZone: 'Europe/London',
        endDate: null,
        from: '2027-03-27T00:00:00Z',
        to: '2027-03-29T00:00:00Z',
      }),
    ).toEqual(['2027-03-27T08:00:00.000Z', '2027-03-28T07:00:00.000Z']));
  it('nothing before the start', () =>
    expect(
      occurrencesBetween({
        rule: { type: 'daily' },
        startsAt: '2026-12-05T00:00:00Z',
        timeZone: KL,
        endDate: null,
        from: '2026-12-01T00:00:00Z',
        to: '2026-12-06T00:00:00Z',
      }),
    ).toEqual(['2026-12-05T00:00:00.000Z']));
});

describe('allDayOccurrencesBetween', () => {
  it('all-day yearly birthday on 29 Feb (TS-12)', () =>
    expect(
      allDayOccurrencesBetween({
        repeat: 'yearly',
        startDate: '2028-02-29',
        fromDate: '2029-01-01',
        toDate: '2030-01-01',
      }),
    ).toEqual(['2029-02-28']));
  it('all-day yearly keeps 29 Feb in leap years', () =>
    expect(
      allDayOccurrencesBetween({
        repeat: 'yearly',
        startDate: '2028-02-29',
        fromDate: '2032-01-01',
        toDate: '2033-01-01',
      }),
    ).toEqual(['2032-02-29']));
  it('all-day weekly', () =>
    expect(
      allDayOccurrencesBetween({
        repeat: 'weekly',
        startDate: '2026-12-01',
        fromDate: '2026-12-01',
        toDate: '2026-12-16',
      }),
    ).toEqual(['2026-12-01', '2026-12-08', '2026-12-15']));
  it('all-day none', () =>
    expect(
      allDayOccurrencesBetween({
        repeat: 'none',
        startDate: '2026-12-05',
        fromDate: '2026-12-01',
        toDate: '2026-12-31',
      }),
    ).toEqual(['2026-12-05']));
});

describe('rules', () => {
  it('rejects interval 1', () =>
    expect(repeatRuleSchema.safeParse({ type: 'interval', every_days: 1 }).success).toBe(false));
  it('rejects weekly without days', () =>
    expect(repeatRuleSchema.safeParse({ type: 'weekly', days: [] }).success).toBe(false));
  it('maps event repeats', () => {
    expect(eventRepeatToRule('none')).toBeNull();
    expect(eventRepeatToRule('weekly')).toEqual({ type: 'weekly', days: [] });
    expect(eventRepeatToRule('yearly')).toEqual({ type: 'yearly' });
  });
});
