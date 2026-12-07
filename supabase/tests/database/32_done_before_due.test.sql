-- DEC-39: swiping your own note away records Done even before the Scheduler has logged
-- the occurrence, so the rest of the family sees Done instead of Missed later.
begin;
select plan(9);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.login_as('mum');
select public.create_family('Done family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));

-- Mum's daily medication, shared with everyone, first due in two hours.
select tests.login_as('mum');
create temp table r on commit drop as
  select id, starts_at from public.create_reminder(jsonb_build_object(
    'title', 'Vitamins', 'category', 'medication', 'visibility', 'everyone',
    'starts_at', date_trunc('minute', now() + interval '2 hours'),
    'repeat_rule', '{"type":"daily"}'::jsonb));
grant select on r to authenticated;

select is((public.act_on_occurrence_at((select id from r), (select starts_at from r), 'done')->>'already_recorded'), 'false',
  'Mum records Done for an occurrence that is not due yet');
reset role;
select results_eq(
  format($$ select status, acted_by = %L, late from public.reminder_logs where reminder_id = %L $$, tests.uid('mum'), (select id from r)),
  $$ values ('done'::text, true, false) $$,
  'a Done log by Mum is saved, not late');

-- The Scheduler later reaches the occurrence: its insert changes nothing.
insert into public.reminder_logs (reminder_id, scheduled_for) values ((select id from r), (select starts_at from r))
on conflict (reminder_id, scheduled_for) do nothing;
select is((select status from public.reminder_logs where reminder_id = (select id from r)), 'done',
  'the Scheduler does not turn it back to pending');

select tests.login_as('dad');
select is((select status from public.reminder_logs where reminder_id = (select id from r)), 'done',
  'Dad sees it as Done');
select throws_ok(format($$ select public.act_on_occurrence_at(%L, %L, 'done') $$, (select id from r), (select starts_at from r)),
  'P0001', 'forbidden', 'only the person it is for records Done');

select tests.login_as('mum');
select is((public.act_on_occurrence_at((select id from r), (select starts_at from r), 'done')->>'already_recorded'), 'true',
  'doing it twice records it once');
select throws_ok(format($$ select public.act_on_occurrence_at(%L, %L, 'done') $$, (select id from r), (select starts_at + interval '2 days' from r)),
  'P0001', 'validation_error:at', 'not more than a day ahead');
select throws_ok(format($$ select public.act_on_occurrence_at(%L, %L, 'done') $$, (select id from r), (select starts_at - interval '1 day' from r)),
  'P0001', 'validation_error:at', 'not before the reminder starts');

-- With a pending log already there (a reminder already due), that log is used.
create temp table w on commit drop as
  select id, starts_at from public.create_reminder(jsonb_build_object(
    'title', 'Walk', 'starts_at', date_trunc('minute', now() - interval '10 minutes')));
reset role;
insert into public.reminder_logs (reminder_id, scheduled_for) values ((select id from w), (select starts_at from w));
grant select on w to authenticated;
select tests.login_as('mum');
select public.act_on_occurrence_at((select id from w), (select starts_at from w), 'done');
reset role;
select results_eq(format($$ select status, count(*) from public.reminder_logs where reminder_id = %L group by status $$, (select id from w)),
  $$ values ('done'::text, 1::bigint) $$,
  'the pending log is marked Done, with no second log');

select * from finish();
rollback;
