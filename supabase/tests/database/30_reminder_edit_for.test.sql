-- Editing who a reminder is for (FR-035): the edit form offers For, so saving must keep it.
begin;
select plan(7);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.create_user('gran');
select tests.create_user('stranger');
select tests.login_as('mum');
select public.create_family('Edit family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));
reset role;
delete from inv;
select tests.login_as('mum');
insert into inv select * from public.create_invite();
select tests.login_as('gran');
select public.accept_invite((select code from inv));
reset role;
update public.profiles set time_zone = 'Europe/London' where id = tests.uid('gran');

select tests.login_as('dad');
create temp table r on commit drop as
  select id from public.create_reminder('{"title":"Buy milk","starts_at":"2026-12-20T02:00:00Z"}'::jsonb);
grant select on r to authenticated;

select public.update_reminder((select id from r),
  jsonb_build_object('title', 'Buy milk', 'starts_at', '2026-12-20T02:00:00Z', 'for_user_id', tests.uid('gran')), null);
reset role;
select is((select for_user_id from public.reminders where id = (select id from r)), tests.uid('gran'),
  'changing For on an edit is saved');
select is((select time_zone from public.reminders where id = (select id from r)), 'Europe/London',
  'the reminder follows the time zone of the person it is now for');
select is((select created_by from public.reminders where id = (select id from r)), tests.uid('dad'),
  'the person who set it stays the same');

select tests.login_as('gran');
select is((select count(*) from public.reminders where id = (select id from r)), 1::bigint,
  'the person it is now for can see it');

select tests.login_as('dad');
select public.update_reminder((select id from r),
  '{"title":"Buy oat milk","starts_at":"2026-12-20T02:00:00Z"}'::jsonb, null);
reset role;
select is((select for_user_id from public.reminders where id = (select id from r)), tests.uid('gran'),
  'an edit without For keeps who it is for');

select tests.login_as('dad');
select throws_ok(format($$ select public.update_reminder(%L, %L::jsonb, null) $$, (select id from r),
  jsonb_build_object('title', 'Buy milk', 'starts_at', '2026-12-20T02:00:00Z', 'for_user_id', tests.uid('stranger'))),
  'P0001', 'validation_error:participants', 'For must be someone in the family');

-- Gran's Only us lock is hers; once the reminder is for someone else it no longer applies.
select tests.login_as('gran');
select public.set_reminder_visibility((select id from r), 'private');
select tests.login_as('dad');
select public.update_reminder((select id from r),
  jsonb_build_object('title', 'Buy milk', 'starts_at', '2026-12-20T02:00:00Z', 'for_user_id', tests.uid('mum')), null);
reset role;
select is((select visibility_locked from public.reminders where id = (select id from r)), false,
  'moving it to someone else lifts the previous person''s lock');

select * from finish();
rollback;
