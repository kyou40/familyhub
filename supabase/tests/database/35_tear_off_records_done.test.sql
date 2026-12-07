-- DEC-48: tearing off your own note records Done on the server, so the Dashboard and the
-- rest of the family agree with Home even when the phone still runs an older copy of the
-- app that only hid the note. Someone else's note torn off is only hidden, as before.
begin;
select plan(7);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.login_as('mum');
select public.create_family('Tear family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));

-- Mum's shared medication, due in ten minutes; and her walk, due ten minutes ago.
select tests.login_as('mum');
create temp table r on commit drop as
  select id, starts_at from public.create_reminder(jsonb_build_object(
    'title', 'Take medicine', 'category', 'medication', 'visibility', 'everyone',
    'starts_at', date_trunc('minute', now() + interval '10 minutes'), 'repeat_rule', '{"type":"daily"}'::jsonb));
create temp table w on commit drop as
  select id, starts_at from public.create_reminder(jsonb_build_object(
    'title', 'Walk', 'visibility', 'everyone', 'starts_at', date_trunc('minute', now() - interval '10 minutes')));
create temp table m on commit drop as
  select id, starts_at from public.create_reminder(jsonb_build_object(
    'title', 'Water plants', 'visibility', 'everyone', 'starts_at', date_trunc('minute', now() - interval '2 hours')));
grant select on r, w, m to authenticated;
reset role;
insert into public.reminder_logs (reminder_id, scheduled_for) values ((select id from w), (select starts_at from w));
insert into public.reminder_logs (reminder_id, scheduled_for, status) values ((select id from m), (select starts_at from m), 'missed');

-- Dad tears Mum's medication note off his board: it is only hidden.
select tests.login_as('dad');
select public.tear_off_reminder((select id from r), (select starts_at from r));
reset role;
select is((select count(*)::int from public.reminder_logs where reminder_id = (select id from r)), 0,
  'someone else tearing off a note does not record Done');
delete from public.reminder_tear_offs;

-- Mum tears off her own note before it is due: Done is recorded.
select tests.login_as('mum');
select public.tear_off_reminder((select id from r), (select starts_at from r));
reset role;
select results_eq(
  format($$ select status, acted_by = %L, late from public.reminder_logs where reminder_id = %L $$, tests.uid('mum'), (select id from r)),
  $$ values ('done'::text, true, false) $$,
  'her own note torn off before it is due is Done');

-- The Scheduler reaching it later changes nothing.
insert into public.reminder_logs (reminder_id, scheduled_for) values ((select id from r), (select starts_at from r))
on conflict (reminder_id, scheduled_for) do nothing;
select is((select status from public.reminder_logs where reminder_id = (select id from r)), 'done',
  'it stays Done when the Scheduler reaches it');

-- An overdue note (a pending log) torn off: Done.
select tests.login_as('mum');
select public.tear_off_reminder((select id from w), (select starts_at from w));
reset role;
select is((select status from public.reminder_logs where reminder_id = (select id from w)), 'done',
  'an overdue note torn off is Done');

-- A missed note torn off the same day: Done, late.
select tests.login_as('mum');
select public.tear_off_reminder((select id from m), (select starts_at from m));
reset role;
select results_eq(
  format($$ select status, late from public.reminder_logs where reminder_id = %L $$, (select id from m)),
  $$ values ('done'::text, true) $$,
  'a missed note torn off is Done, late');

-- A time far from now is only hidden, without an error.
select tests.login_as('mum');
select lives_ok(format($$ select public.tear_off_reminder(%L, %L) $$, (select id from r), (select starts_at + interval '3 days' from r)),
  'a note days away torn off is only hidden');
reset role;
select is((select count(*)::int from public.reminder_logs where reminder_id = (select id from r)), 1,
  'and no log is made for it');

select * from finish();
rollback;
