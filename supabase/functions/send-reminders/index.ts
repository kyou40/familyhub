// POST /functions/v1/send-reminders, header x-cron-secret. pg_cron calls it every
// minute (spec H.4). Each run covers [minute - 15 min, minute + 60 s) so a late run
// catches up; unique keys make every step safe to repeat (FR-039).
import { formatInTimeZone } from 'date-fns-tz';
import { adminClient, env } from '../_shared/admin.ts';
import { corsHeaders, errorResponse, json, safeEqual } from '../_shared/http.ts';
import { LIMITS } from '../_shared/limits.ts';
import { missedRecipients, planDueOccurrences, planEventReminders, type SchedEvent, type SchedReminder } from '../_shared/scheduler/plan.ts';
import { nextRetryAt, pushDecision, pushText, type NotificationRow, type Prefs, type QuietHours } from '../_shared/scheduler/pushPolicy.ts';
import { pushConfigured, sendWebPush, type Subscription } from '../_deno/push.ts';

declare const Deno: { env: { get(name: string): string | undefined }; serve: (h: (r: Request) => Promise<Response>) => void };

type Reminder = SchedReminder & { family_id: string; title: string; category: 'medication' | 'appointment' | 'other' };
type Event = SchedEvent & { family_id: string; title: string; everyone: boolean; event_participants: { user_id: string }[] };
type Profile = {
  id: string;
  display_name: string;
  time_zone: string;
  notification_prefs: Prefs;
  quiet_hours: QuietHours;
  show_med_titles_in_push: boolean;
};

const timeIn = (iso: string, tz: string) => formatInTimeZone(new Date(iso), tz, 'h:mm a');

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (!safeEqual(req.headers.get('x-cron-secret') ?? '', env('CRON_SECRET'))) {
    return errorResponse(401, 'unauthenticated', 'Not allowed.');
  }
  const db = adminClient();
  const now = new Date();
  const minute = Math.floor(now.getTime() / 60_000) * 60_000;
  const windowStart = new Date(minute - LIMITS.schedulerCatchUpMinutes * 60_000).toISOString();
  const windowEnd = new Date(minute + 60_000).toISOString();

  const [{ data: reminderRows }, { data: profileRows }, { data: memberRows }] = await Promise.all([
    db.from('reminders').select('id, family_id, for_user_id, title, category, starts_at, time_zone, repeat_rule, end_date, alert_scope, alert_user_id'),
    db.from('profiles').select('id, display_name, time_zone, notification_prefs, quiet_hours, show_med_titles_in_push'),
    db.from('family_members').select('family_id, user_id'),
  ]);
  const reminders = (reminderRows ?? []) as Reminder[];
  const profiles = new Map(((profileRows ?? []) as Profile[]).map((p) => [p.id, p]));
  const membersOf = new Map<string, string[]>();
  for (const m of (memberRows ?? []) as { family_id: string; user_id: string }[]) {
    membersOf.set(m.family_id, [...(membersOf.get(m.family_id) ?? []), m.user_id]);
  }
  const byId = new Map(reminders.map((r) => [r.id, r]));
  const tzOf = (userId: string) => profiles.get(userId)?.time_zone ?? 'Asia/Kuala_Lumpur';
  const nameOf = (userId: string) => profiles.get(userId)?.display_name ?? 'A family member';

  // 1. Occurrences due in the window, each with one notification for the person it is for.
  let occurrences = 0;
  const planned = planDueOccurrences(reminders, windowStart, windowEnd);
  if (planned.length > 0) {
    const { data: created } = await db
      .from('reminder_logs')
      .upsert(planned, { onConflict: 'reminder_id,scheduled_for', ignoreDuplicates: true })
      .select('id, reminder_id, scheduled_for');
    const rows = (created ?? []) as { id: string; reminder_id: string; scheduled_for: string }[];
    occurrences = rows.length;
    const notes = rows.flatMap((l) => {
      const r = byId.get(l.reminder_id);
      if (!r) return [];
      return [{
        user_id: r.for_user_id,
        type: 'reminder_due',
        title: r.title,
        body: `Due at ${timeIn(l.scheduled_for, tzOf(r.for_user_id))}`,
        target_url: '/',
        dedupe_key: `due:${l.id}`,
      }];
    });
    if (notes.length) await db.from('notifications').upsert(notes, { onConflict: 'user_id,dedupe_key', ignoreDuplicates: true });
  }

  // 2. Pending for more than 30 minutes: missed, and the alert recipients hear once (FR-042).
  const missedBefore = new Date(now.getTime() - LIMITS.missedAfterMinutes * 60_000).toISOString();
  const { data: missedRows } = await db
    .from('reminder_logs')
    .update({ status: 'missed' })
    .eq('status', 'pending')
    .lt('scheduled_for', missedBefore)
    .select('id, reminder_id, scheduled_for');
  const missed = (missedRows ?? []) as { id: string; reminder_id: string; scheduled_for: string }[];
  const missedNotes = missed.flatMap((l) => {
    const r = byId.get(l.reminder_id);
    if (!r) return [];
    return missedRecipients(r, membersOf.get(r.family_id) ?? []).map((user_id) => ({
      user_id,
      type: 'reminder_missed',
      title: `Missed: ${r.title}`,
      body: `${nameOf(r.for_user_id)} has not ticked the ${timeIn(l.scheduled_for, tzOf(user_id))} reminder.`,
      target_url: '/dashboard',
      dedupe_key: `missed:${l.id}:${user_id}`,
    }));
  });
  if (missedNotes.length) await db.from('notifications').upsert(missedNotes, { onConflict: 'user_id,dedupe_key', ignoreDuplicates: true });

  // 3. Event reminders for participants, or every member when the event is for everyone.
  const { data: eventRows } = await db
    .from('events')
    .select('id, family_id, title, all_day, starts_at, start_date, repeat, reminder_minutes, time_zone, created_at, everyone, event_participants(user_id)')
    .not('reminder_minutes', 'is', null);
  const events = (eventRows ?? []) as Event[];
  const eventById = new Map(events.map((e) => [e.id, e]));
  const eventNotes = planEventReminders(events, windowStart, windowEnd).flatMap((p) => {
    const e = eventById.get(p.event_id)!;
    const who = e.everyone ? (membersOf.get(e.family_id) ?? []) : e.event_participants.map((x) => x.user_id);
    return who.map((user_id) => ({
      user_id,
      type: 'event_reminder',
      title: e.title,
      body: e.all_day
        ? `On ${formatInTimeZone(new Date(p.occurrence_start), e.time_zone, 'EEEE d MMMM')}, all day`
        : `Starts at ${timeIn(p.occurrence_start, tzOf(user_id))}`,
      target_url: `/calendar?event=${e.id}`,
      dedupe_key: `event:${e.id}:${p.occurrence_start}:${e.reminder_minutes}`,
    }));
  });
  if (eventNotes.length) await db.from('notifications').upsert(eventNotes, { onConflict: 'user_id,dedupe_key', ignoreDuplicates: true });

  // 4. Push sender (FR-040, FR-093 to FR-095, L.2).
  let pushes = 0;
  const { data: pendingRows } = await db
    .from('notifications')
    .select('id, user_id, type, title, body, target_url, created_at, dedupe_key, push_attempts, next_push_at')
    .eq('push_status', 'pending')
    .or(`next_push_at.is.null,next_push_at.lte.${now.toISOString()}`)
    .order('created_at')
    .limit(500);
  const pending = (pendingRows ?? []) as (NotificationRow & { dedupe_key: string; push_attempts: number })[];
  if (pending.length > 0) {
    const configured = pushConfigured((n) => Deno.env.get(n));
    const vapid = { keysJson: Deno.env.get('VAPID_KEYS_JSON') ?? '', subject: Deno.env.get('VAPID_SUBJECT') ?? '' };
    const { data: subRows } = await db
      .from('push_subscriptions')
      .select('id, user_id, endpoint, p256dh, auth')
      .in('user_id', [...new Set(pending.map((n) => n.user_id))]);
    const subsOf = new Map<string, Subscription[]>();
    for (const s of (subRows ?? []) as (Subscription & { user_id: string })[]) {
      subsOf.set(s.user_id, [...(subsOf.get(s.user_id) ?? []), s]);
    }
    const logIdOf = (n: { dedupe_key: string }) => (n.dedupe_key.startsWith('due:') ? n.dedupe_key.slice(4) : null);
    const dueLogIds = pending.map(logIdOf).filter((x): x is string => x !== null);
    const { data: dueLogs } = dueLogIds.length
      ? await db.from('reminder_logs').select('id, reminder_id, scheduled_for').in('id', dueLogIds)
      : { data: [] };
    const logById = new Map(((dueLogs ?? []) as { id: string; reminder_id: string; scheduled_for: string }[]).map((l) => [l.id, l]));

    for (const n of pending) {
      const p = profiles.get(n.user_id);
      const subs = subsOf.get(n.user_id) ?? [];
      const prefs: Prefs = { ...(p?.notification_prefs ?? { missed: true, event: true, chat: false, chat_muted: false }), show_med_titles_in_push: p?.show_med_titles_in_push };
      const decision = pushDecision(n, prefs, p?.quiet_hours ?? null, now.toISOString(), p?.time_zone ?? 'Asia/Kuala_Lumpur');
      if (!configured || decision === 'skip' || subs.length === 0) {
        await db.from('notifications').update({ push_status: 'skipped' }).eq('id', n.id);
        await db.from('delivery_log').insert({
          notification_id: n.id,
          status: 'skipped',
          attempt: n.push_attempts + 1,
          error: !configured ? 'push not configured' : decision === 'skip' ? 'preferences' : 'no device',
        });
        continue;
      }
      const logId = logIdOf(n);
      const log = logId ? logById.get(logId) : undefined;
      const reminder = log ? byId.get(log.reminder_id) : undefined;
      const text = pushText(n, prefs, reminder?.category, log ? timeIn(log.scheduled_for, p?.time_zone ?? 'Asia/Kuala_Lumpur') : undefined);
      const payload = {
        ...text,
        url: n.target_url,
        tag: n.id,
        kind: n.type,
        ...(log ? { log_id: log.id } : {}),
        ...(n.type === 'reminder_due'
          ? { actions: [{ action: 'done', title: reminder?.category === 'medication' ? 'Taken' : 'Done' }, { action: 'skip', title: 'Skip' }] }
          : {}),
      };
      let delivered = false;
      let retry = false;
      const errors: string[] = [];
      for (const s of subs) {
        const r = await sendWebPush(s, payload, vapid);
        if (r.ok) {
          delivered = true;
          await db.from('push_subscriptions').update({ last_used_at: now.toISOString() }).eq('id', s.id);
        } else {
          errors.push(r.error);
          if (r.gone) await db.from('push_subscriptions').delete().eq('id', s.id);
          if (r.retry) retry = true;
        }
      }
      const attempts = n.push_attempts + 1;
      if (delivered) {
        pushes++;
        await db.from('notifications').update({ push_status: 'sent', push_attempts: attempts }).eq('id', n.id);
        await db.from('delivery_log').insert({ notification_id: n.id, status: 'sent', attempt: attempts });
      } else {
        const next = retry ? nextRetryAt(attempts, n.created_at, n.type, now.toISOString()) : null;
        await db
          .from('notifications')
          .update({ push_status: next ? 'pending' : 'failed', push_attempts: attempts, next_push_at: next })
          .eq('id', n.id);
        await db.from('delivery_log').insert({ notification_id: n.id, status: 'failed', attempt: attempts, error: errors.join('; ').slice(0, 300) });
      }
    }
  }

  // 5. Expired location shares go, with their viewer lists (FR-083).
  const { data: expired } = await db
    .from('location_shares')
    .delete()
    .lte('expires_at', now.toISOString())
    .select('user_id');
  const expiredOwners = ((expired ?? []) as { user_id: string }[]).map((e) => e.user_id);
  if (expiredOwners.length) await db.from('location_viewers').delete().in('owner_id', expiredOwners);

  return json(200, { occurrences, missed: missed.length, eventReminders: eventNotes.length, pushes, expiredShares: expiredOwners.length });
});
