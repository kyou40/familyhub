import { describe, expect, it } from 'vitest';
import { buildDashboard } from '@/features/dashboard/selectors';
import type { LogRow, ReminderItem, ReminderRow } from '@/features/reminders/selectors';
import type { EventRow } from '@/features/calendar/expand';

const TZ = 'Asia/Kuala_Lumpur';
const NOW = '2026-12-01T02:00:00Z'; // 10:00 on Tue 1 Dec in KL
const reminder = (r: Partial<ReminderRow>): ReminderRow => ({
  id: 'r1',
  family_id: 'f1',
  created_by: 'me',
  for_user_id: 'me',
  title: 'Vitamins',
  note: '',
  category: 'medication',
  starts_at: '2026-12-02T00:00:00Z', // 08:00 KL on 2 Dec
  time_zone: TZ,
  repeat_rule: null,
  end_date: null,
  visibility: 'private',
  visibility_locked: false,
  alert_scope: 'none',
  alert_user_id: null,
  created_at: '2026-11-30T00:00:00Z',
  updated_at: '2026-11-30T00:00:00Z',
  ...r,
});
const log = (l: Partial<LogRow>): LogRow => ({
  id: 'l1',
  reminder_id: 'r1',
  scheduled_for: '2026-11-30T00:00:00Z',
  status: 'done',
  acted_by: 'me',
  acted_at: '2026-11-30T00:05:00Z',
  late: false,
  ...l,
});
const allDayEvent: EventRow = {
  id: 'e1',
  family_id: 'f1',
  title: 'School holiday',
  description: '',
  place: '',
  all_day: true,
  starts_at: null,
  ends_at: null,
  start_date: '2026-12-02',
  end_date: null,
  category: 'family',
  repeat: 'none',
  reminder_minutes: null,
  everyone: true,
  source: 'manual',
  created_by: 'me',
  time_zone: TZ,
  created_at: '2026-11-30T00:00:00Z',
  updated_at: '2026-11-30T00:00:00Z',
  event_participants: [],
} as unknown as EventRow;

const build = (a: { reminders?: ReminderRow[]; logs?: LogRow[]; events?: EventRow[]; isTorn?: (i: ReminderItem) => boolean }) =>
  buildDashboard({
    reminders: a.reminders ?? [],
    logs: a.logs ?? [],
    events: a.events ?? [],
    meId: 'me',
    now: NOW,
    tz: TZ,
    isTorn: a.isTorn,
  });

// Today in KL is Tue 1 Dec; 12:00 KL is 04:00Z.
const todayEvent: EventRow = { ...allDayEvent, id: 'e0', title: 'Parents day', start_date: '2026-12-01' } as unknown as EventRow;

describe('buildDashboard (FR-050)', () => {
  it('lists events and reminders of the next 7 days, split into Mine and Family (DEC-62)', () => {
    const gran = reminder({ id: 'r2', title: 'Gran physio', for_user_id: 'gran', created_by: 'gran', visibility: 'everyone' });
    const d = build({ reminders: [reminder({}), gran], events: [allDayEvent] });
    expect(d.upcoming.mine.map((i) => [i.kind, i.title])).toEqual([['event', 'School holiday'], ['reminder', 'Vitamins']]);
    expect(d.upcoming.family.map((i) => [i.kind, i.title])).toEqual([['event', 'School holiday'], ['reminder', 'Gran physio']]);
    expect(d.today.mine).toEqual([]);
  });

  it('lists history newest first with status and late', () => {
    const d = build({
      reminders: [reminder({ starts_at: '2026-11-29T00:00:00Z', repeat_rule: { type: 'daily' } })],
      logs: [
        log({ id: 'a', scheduled_for: '2026-11-29T00:00:00Z', status: 'missed', acted_by: null, acted_at: null }),
        log({ id: 'b', scheduled_for: '2026-11-30T00:00:00Z', status: 'done', late: true }),
      ],
    });
    expect(d.history.map((i) => [i.logId, i.status, i.late])).toEqual([
      ['b', 'done', true],
      ['a', 'missed', false],
    ]);
  });

  it('collects one-off reminders whose last occurrence is done', () => {
    const d = build({
      reminders: [reminder({ id: 'once', starts_at: '2026-11-30T00:00:00Z' }), reminder({ id: 'daily', repeat_rule: { type: 'daily' } })],
      logs: [log({ reminder_id: 'once' }), log({ id: 'l2', reminder_id: 'daily' })],
    });
    expect(d.done.map((i) => i.reminderId)).toEqual(['once']);
  });

  it("splits today's reminders into Mine and Family; events show in both", () => {
    const at = '2026-12-01T04:00:00Z';
    const d = build({
      reminders: [
        reminder({ id: 'mine', starts_at: at }),
        reminder({ id: 'forKid', for_user_id: 'kid', starts_at: at }),
        reminder({ id: 'mumsShared', for_user_id: 'mum', created_by: 'mum', visibility: 'everyone', starts_at: at }),
      ],
      events: [todayEvent],
    });
    expect(d.today.mine.map((i) => (i.kind === 'event' ? i.title : i.reminderId))).toEqual(['Parents day', 'mine']);
    expect(d.today.family.map((i) => (i.kind === 'event' ? i.title : i.reminderId))).toEqual(['Parents day', 'forKid', 'mumsShared']);
    expect(d.today.mine[1]).toMatchObject({ kind: 'reminder', visibility: 'private' });
  });

  it('leaves a note that was swiped off out of Today', () => {
    const at = '2026-12-01T04:00:00Z';
    const d = build({
      reminders: [reminder({ id: 'torn', starts_at: at }), reminder({ id: 'kept', starts_at: at, title: 'Walk' })],
      isTorn: (i) => i.reminderId === 'torn' && Date.parse(i.at) === Date.parse(at),
    });
    expect(d.today.mine.map((i) => (i.kind === 'reminder' ? i.reminderId : i.title))).toEqual(['kept']);
  });
});
