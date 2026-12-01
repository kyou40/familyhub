import { describe, expect, it } from 'vitest';
import { buildPanel, defaultAlert, type LogRow, type ReminderRow } from '@/features/reminders/selectors';

const TZ = 'Asia/Kuala_Lumpur';
const base: ReminderRow = {
  id: 'r1',
  family_id: 'f1',
  created_by: 'me',
  for_user_id: 'me',
  title: 'Vitamins',
  note: '',
  category: 'medication',
  starts_at: '2026-12-02T00:00:00Z',
  time_zone: TZ,
  repeat_rule: null,
  end_date: null,
  visibility: 'private',
  visibility_locked: false,
  alert_scope: 'none',
  alert_user_id: null,
  created_at: '2026-11-30T00:00:00Z',
  updated_at: '2026-11-30T00:00:00Z',
};
const log = (l: Partial<LogRow>): LogRow => ({
  id: 'l1',
  reminder_id: 'r1',
  scheduled_for: '2026-12-01T00:00:00Z',
  status: 'pending',
  acted_by: null,
  acted_at: null,
  late: false,
  ...l,
});

describe('buildPanel (FR-049)', () => {
  it("buildPanel uses the member's local day", () => {
    // 16:30 UTC on 1 Dec is 00:30 on 2 Dec in Kuala Lumpur; 00:00 UTC on 2 Dec is 08:00 there.
    const p = buildPanel({ reminders: [base], logs: [], meId: 'me', now: '2026-12-01T16:30:00Z', tz: TZ });
    expect(p.today.map((i) => [i.reminderId, i.status])).toEqual([['r1', 'upcoming']]);
    expect(p.upcoming).toEqual([]);
  });

  it('a pending occurrence past its time is overdue and carries its log', () => {
    const r = { ...base, starts_at: '2026-12-01T00:00:00Z' };
    const p = buildPanel({ reminders: [r], logs: [log({})], meId: 'me', now: '2026-12-01T00:10:00Z', tz: TZ });
    expect(p.today[0]).toMatchObject({ status: 'overdue', logId: 'l1', at: '2026-12-01T00:00:00.000Z' });
  });

  it('lists the family’s Everyone reminders with who acted', () => {
    const r = { ...base, for_user_id: 'mum', created_by: 'mum', visibility: 'everyone' as const, starts_at: '2026-12-01T00:00:00Z' };
    const p = buildPanel({
      reminders: [r],
      logs: [log({ status: 'done', acted_by: 'mum', acted_at: '2026-12-01T00:05:00Z' })],
      meId: 'me',
      now: '2026-12-01T02:00:00Z',
      tz: TZ,
    });
    expect(p.today).toEqual([]);
    expect(p.family[0]).toMatchObject({ status: 'done', actedBy: 'mum', forUserId: 'mum' });
  });

  it('upcoming shows the next occurrence of each of my reminders within 7 days', () => {
    const daily = { ...base, id: 'r2', starts_at: '2026-11-20T01:00:00Z', repeat_rule: { type: 'daily' as const } };
    const later = { ...base, id: 'r3', starts_at: '2026-12-20T01:00:00Z' };
    const p = buildPanel({ reminders: [daily, later], logs: [], meId: 'me', now: '2026-12-01T03:00:00Z', tz: TZ });
    expect(p.today.map((i) => i.reminderId)).toEqual(['r2']);
    expect(p.upcoming.map((i) => [i.reminderId, i.at])).toEqual([['r2', '2026-12-02T01:00:00.000Z']]);
  });

  it('sorts today by time', () => {
    const a = { ...base, id: 'a', starts_at: '2026-12-01T10:00:00Z' };
    const b = { ...base, id: 'b', starts_at: '2026-12-01T02:00:00Z' };
    const p = buildPanel({ reminders: [a, b], logs: [], meId: 'me', now: '2026-12-01T01:00:00Z', tz: TZ });
    expect(p.today.map((i) => i.reminderId)).toEqual(['b', 'a']);
  });
});

describe('defaultAlert (FR-037)', () => {
  it('alerts the setter for a reminder for someone else', () => {
    expect(defaultAlert('mum', 'me', 'private')).toEqual({ scope: 'member', userId: 'me' });
  });
  it('alerts nobody for your own reminder', () => {
    expect(defaultAlert('me', 'me', 'private')).toEqual({ scope: 'none' });
  });
  it('alerts everyone when everyone can see it', () => {
    expect(defaultAlert('me', 'me', 'everyone')).toEqual({ scope: 'everyone' });
    expect(defaultAlert('mum', 'me', 'everyone')).toEqual({ scope: 'everyone' });
  });
});
