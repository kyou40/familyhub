import { describe, expect, it } from 'vitest';
import { missedRecipients, planDueOccurrences, planEventReminders } from '@shared/scheduler/plan';
import { nextRetryAt, pushDecision, pushText, type NotificationRow } from '@shared/scheduler/pushPolicy';

const TZ = 'Asia/Kuala_Lumpur';
const daily = {
  id: 'r1',
  for_user_id: 'mum',
  starts_at: '2026-11-20T00:00:00Z', // 08:00 KL
  time_zone: TZ,
  repeat_rule: { type: 'daily' as const },
  end_date: null,
  alert_scope: 'none' as const,
  alert_user_id: null,
};

describe('planDueOccurrences (FR-039)', () => {
  it('finds the 08:00 KL occurrence in a window around it', () => {
    const r = planDueOccurrences([daily], '2026-12-01T23:45:00Z', '2026-12-02T00:01:00Z');
    expect(r).toEqual([{ reminder_id: 'r1', scheduled_for: '2026-12-02T00:00:00.000Z' }]);
  });
  it('is pure: the same window gives the same output (the DB key makes it idempotent)', () => {
    const a = planDueOccurrences([daily], '2026-12-01T23:45:00Z', '2026-12-02T00:01:00Z');
    expect(planDueOccurrences([daily], '2026-12-01T23:45:00Z', '2026-12-02T00:01:00Z')).toEqual(a);
  });
  it('finds nothing outside the window', () => {
    expect(planDueOccurrences([daily], '2026-12-02T00:01:00Z', '2026-12-02T00:02:00Z')).toEqual([]);
  });
});

describe('planEventReminders', () => {
  const event = {
    id: 'e1',
    all_day: false,
    starts_at: '2026-12-02T02:00:00Z', // 10:00 KL
    start_date: null,
    repeat: 'none' as const,
    reminder_minutes: 15,
    time_zone: TZ,
    created_at: '2026-12-01T00:00:00Z',
  };
  it('reminds 15 minutes before a 10:00 KL event', () => {
    expect(planEventReminders([event], '2026-12-02T01:44:00Z', '2026-12-02T01:46:00Z')).toEqual([
      { event_id: 'e1', occurrence_start: '2026-12-02T02:00:00.000Z', remind_at: '2026-12-02T01:45:00.000Z' },
    ]);
  });
  it('skips a reminder time before the event was created', () => {
    const late = { ...event, created_at: '2026-12-02T01:50:00Z' };
    expect(planEventReminders([late], '2026-12-02T01:30:00Z', '2026-12-02T02:00:00Z')).toEqual([]);
  });
  it('reminds the day before an all-day event at local midnight', () => {
    const allDay = { ...event, all_day: true, starts_at: null, start_date: '2026-12-05', reminder_minutes: 1440 };
    expect(planEventReminders([allDay], '2026-12-03T15:59:00Z', '2026-12-03T16:01:00Z')).toEqual([
      { event_id: 'e1', occurrence_start: '2026-12-04T16:00:00.000Z', remind_at: '2026-12-03T16:00:00.000Z' },
    ]);
  });
});

describe('missedRecipients (FR-042)', () => {
  const readers = ['mum', 'dad', 'kid'];
  it('everyone means every reader except the person it is for', () => {
    expect(missedRecipients({ ...daily, alert_scope: 'everyone' }, readers)).toEqual(['dad', 'kid']);
  });
  it('member means the chosen member; none means nobody', () => {
    expect(missedRecipients({ ...daily, alert_scope: 'member', alert_user_id: 'dad' }, readers)).toEqual(['dad']);
    expect(missedRecipients(daily, readers)).toEqual([]);
  });
});

const n = (over: Partial<NotificationRow>): NotificationRow => ({
  id: 'n1',
  user_id: 'mum',
  type: 'reminder_due',
  title: 'Blood pressure pill',
  body: 'Due at 8:00 AM',
  target_url: '/',
  created_at: '2026-12-02T00:00:00Z',
  ...over,
});
const prefs = { missed: true, event: true, chat: false, chat_muted: false };

describe('pushText (FR-092)', () => {
  it('hides a medication title unless the member opted in', () => {
    expect(pushText(n({}), { ...prefs, show_med_titles_in_push: false }, 'medication', '8:00 AM')).toEqual({
      title: 'FamilyHub',
      body: 'Time for your reminder (8:00 AM)',
    });
    expect(pushText(n({}), { ...prefs, show_med_titles_in_push: true }, 'medication', '8:00 AM')).toEqual({
      title: 'Blood pressure pill',
      body: 'Due at 8:00 AM',
    });
  });
});

describe('pushDecision (FR-093 to FR-095)', () => {
  const quiet = { start: '22:00', end: '07:00' };
  const night = '2026-12-01T15:00:00Z'; // 23:00 KL
  it('always sends a due reminder, even in quiet hours with toggles off', () => {
    expect(pushDecision(n({}), { ...prefs, missed: false, event: false }, quiet, night, TZ)).toBe('send');
  });
  it('missed alerts follow their toggle but ignore quiet hours', () => {
    expect(pushDecision(n({ type: 'reminder_missed' }), prefs, quiet, night, TZ)).toBe('send');
    expect(pushDecision(n({ type: 'reminder_missed' }), { ...prefs, missed: false }, null, night, TZ)).toBe('skip');
  });
  it('chat and event pushes follow their toggles and quiet hours', () => {
    expect(pushDecision(n({ type: 'chat_message' }), prefs, null, night, TZ)).toBe('skip');
    expect(pushDecision(n({ type: 'chat_message' }), { ...prefs, chat: true }, null, night, TZ)).toBe('send');
    expect(pushDecision(n({ type: 'chat_message' }), { ...prefs, chat: true, chat_muted: true }, null, night, TZ)).toBe('skip');
    expect(pushDecision(n({ type: 'event_reminder' }), prefs, quiet, night, TZ)).toBe('skip');
    expect(pushDecision(n({ type: 'event_reminder' }), prefs, quiet, '2026-12-01T04:00:00Z', TZ)).toBe('send');
  });

  it('a mention pushes even with chat alerts off or muted, but not in quiet hours (DEC-22)', () => {
    expect(pushDecision(n({ type: 'chat_mention' }), prefs, null, night, TZ)).toBe('send');
    expect(pushDecision(n({ type: 'chat_mention' }), { ...prefs, chat_muted: true }, null, night, TZ)).toBe('send');
    expect(pushDecision(n({ type: 'chat_mention' }), prefs, quiet, night, TZ)).toBe('skip');
  });
});

describe('nextRetryAt (L.2)', () => {
  const created = '2026-12-02T00:00:00Z';
  const at = (min: number) => new Date(Date.parse(created) + min * 60_000).toISOString();
  it('retries after 1, 5 and 15 minutes', () => {
    expect(nextRetryAt(1, created, 'reminder_due', at(0))).toBe(at(1));
    expect(nextRetryAt(2, created, 'reminder_due', at(1))).toBe(at(6));
  });
  it('gives up once past the window', () => {
    expect(nextRetryAt(3, created, 'reminder_due', at(21))).toBeNull();
    expect(nextRetryAt(4, created, 'chat_message', at(1))).toBeNull();
  });
});
