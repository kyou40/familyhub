begin;
select plan(23);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.create_user('kid');
select tests.create_user('stranger');
select tests.login_as('mum');
select public.create_family('Tan family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
insert into inv select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv limit 1));
select tests.login_as('kid');
select public.accept_invite((select code from inv offset 1 limit 1));

-- TS-08: Only us is private to the people involved; Everyone is family-wide.
select tests.login_as('dad');
create temp table r_dad on commit drop as
  select * from public.create_reminder('{"title":"Blood pressure pill","category":"medication","starts_at":"2026-12-05T01:00:00Z"}'::jsonb);
grant select, update on r_dad to authenticated;
select is((select visibility from r_dad), 'private', 'Only us is the default (FR-036)');
select is((select alert_scope from r_dad), 'none', 'alert defaults to Nobody for your own reminder (FR-037)');
select is((select time_zone from r_dad), 'Asia/Kuala_Lumpur', 'stored with the time zone of the person it is for');
select tests.login_as('mum');
select is((select count(*) from public.reminders where id = (select id from r_dad)), 0::bigint, 'Only us: mum cannot read it');
select tests.login_as('kid');
select is((select count(*) from public.reminders where id = (select id from r_dad)), 0::bigint, 'Only us: the kid cannot read it');
select tests.login_as('dad');
select lives_ok(format($$ select public.set_reminder_visibility(%L, 'everyone') $$, (select id from r_dad)),
  'the person it is for can switch to Everyone');
select tests.login_as('kid');
select is((select count(*) from public.reminders where id = (select id from r_dad)), 1::bigint, 'Everyone: the kid reads it');
select tests.login_as('stranger');
select is((select count(*) from public.reminders), 0::bigint, 'a stranger reads nothing');

-- TS-09: the visibility lock.
select tests.login_as('kid');
create temp table r_kid on commit drop as
  select * from public.create_reminder(format('{"title":"Call the school","category":"other","starts_at":"2026-12-05T02:00:00Z","for_user_id":"%s","visibility":"everyone"}', tests.uid('mum'))::jsonb);
grant select on r_kid to authenticated;
select is((select alert_scope from r_kid), 'everyone', 'with Everyone the alert defaults to everyone (FR-037)');
select tests.login_as('mum');
select public.set_reminder_visibility((select id from r_kid), 'private');
select tests.login_as('kid');
select throws_ok(format($$ select public.set_reminder_visibility(%L, 'everyone') $$, (select id from r_kid)),
  'P0001', 'conflict:visibility_locked', 'the creator cannot reopen what the person it is for made private');

-- The alert recipient reads an Only us reminder.
select tests.login_as('mum');
create temp table r_alert on commit drop as
  select * from public.create_reminder(format('{"title":"Dentist","category":"appointment","starts_at":"2026-12-06T03:00:00Z","alert_scope":"member","alert_user_id":"%s"}', tests.uid('dad'))::jsonb);
grant select on r_alert to authenticated;
select tests.login_as('dad');
select is((select count(*) from public.reminders where id = (select id from r_alert)), 1::bigint, 'the alert recipient reads an Only us reminder');

-- Occurrence actions (the Scheduler creates logs; here they are inserted directly).
select tests.logout();
create temp table logs on commit drop as
  with ins as (
    insert into public.reminder_logs (reminder_id, scheduled_for, status) values
      ((select id from r_alert), now() - interval '10 minutes', 'pending'),
      ((select id from r_alert), now() - interval '2 hours', 'missed'),
      ((select id from r_alert), now() - interval '25 hours', 'missed')
    returning id, scheduled_for)
  select id, rank() over (order by scheduled_for desc) as n from ins;
grant select on logs to authenticated;
select tests.login_as('dad');
select throws_ok(format($$ select public.act_on_occurrence(%L, 'done') $$, (select id from logs where n = 1)),
  'P0001', 'forbidden', 'only the person it is for can tick (FR-041)');
select tests.login_as('mum');
select is((public.act_on_occurrence((select id from logs where n = 1), 'done'))->>'already_recorded', 'false', 'first tick records');
select is((public.act_on_occurrence((select id from logs where n = 1), 'skip'))->>'already_recorded', 'true',
  'second action returns already_recorded');
select is((select status from public.reminder_logs where id = (select id from logs where n = 1)), 'done', 'the first action wins');
select is((public.act_on_occurrence((select id from logs where n = 2), 'done'))->'log'->>'late', 'true',
  'missed then done within 24 hours is done late (FR-043)');
select throws_ok(format($$ select public.act_on_occurrence(%L, 'done') $$, (select id from logs where n = 3)),
  'P0001', 'conflict:too_late', 'after 24 hours a missed occurrence stays missed');

-- A time zone change keeps the wall-clock time (AC-9.3).
select tests.logout();
update public.reminders set starts_at = '2026-12-01T00:00:00Z' where id = (select id from r_dad);
update public.profiles set time_zone = 'Europe/London' where id = tests.uid('dad');
select is((select starts_at from public.reminders where id = (select id from r_dad)), '2026-12-01T08:00:00Z'::timestamptz,
  'moving from Kuala Lumpur to London keeps 8 AM local');

-- DEC-27: a reminder everyone sees and that alerts everyone can be deleted by anyone in the family.
select tests.login_as('mum');
create temp table r_all on commit drop as
  select * from public.create_reminder('{"title":"Take out the rubbish","category":"other","starts_at":"2026-12-05T12:00:00Z","visibility":"everyone","alert_scope":"everyone"}'::jsonb);
create temp table r_seen on commit drop as
  select * from public.create_reminder('{"title":"Water the plants","category":"other","starts_at":"2026-12-05T12:00:00Z","visibility":"everyone","alert_scope":"none"}'::jsonb);
grant select on r_all, r_seen to authenticated;
select tests.login_as('dad');
delete from public.reminders where id = (select id from r_seen);
select is((select count(*) from public.reminders where id = (select id from r_seen)), 1::bigint,
  'a shared reminder that does not alert everyone stays with its setter');
delete from public.reminders where id = (select id from r_all);
select is((select count(*) from public.reminders where id = (select id from r_all)), 0::bigint,
  'any member deletes a reminder everyone sees and that alerts everyone');
select tests.login_as('stranger');
select is((select count(*) from public.reminders), 0::bigint, 'nobody outside the family sees family reminders');

-- A member leaving: their reminders go, the ones they set for others stay (D.4).
select tests.login_as('kid');
create temp table r_own on commit drop as
  select * from public.create_reminder('{"title":"Homework","category":"other","starts_at":"2026-12-05T10:00:00Z"}'::jsonb);
grant select on r_own to authenticated;
select public.leave_family();
select tests.logout();
select is((select count(*) from public.reminders where id = (select id from r_own)), 0::bigint,
  'the leaver''s own reminders are deleted');
select is(
  (select count(*) from public.reminders where id = (select id from r_kid) and created_by is null), 1::bigint,
  'a reminder the leaver set for someone else stays, without its creator');

select * from finish();
rollback;
