begin;
select plan(10);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.create_user('stranger');
select tests.login_as('mum');
select public.create_family('Tan family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));

select tests.login_as('mum');
create temp table ev on commit drop as
  select * from public.create_event(
    '{"title":"Dinner","all_day":true,"start_date":"2026-12-05","category":"family"}'::jsonb, '{}');
grant select on ev to authenticated;
select is((select title from ev), 'Dinner', 'member creates an all-day event');
select ok((select everyone from ev), 'no participants means everyone');
select is((select time_zone from ev), 'Asia/Kuala_Lumpur', 'event takes the creator time zone');

select throws_ok(
  $$ select public.create_event('{"title":"Bad","all_day":false,"starts_at":"2026-12-05T11:00:00Z","ends_at":"2026-12-05T10:00:00Z"}'::jsonb, '{}') $$,
  '23514', null, 'end before start rejected');
select throws_ok(
  format($$ select public.create_event('{"title":"Dentist","all_day":false,"starts_at":"2026-12-04T07:00:00Z"}'::jsonb, array[%L]::uuid[]) $$,
    tests.uid('stranger')),
  'P0001', 'validation_error:participants', 'participants must be family members');

-- Only the creator edits or deletes (TS-11, AC-5.4)
select tests.login_as('dad');
select throws_ok(
  format($$ select public.update_event(%L, '{"title":"Hacked","all_day":true,"start_date":"2026-12-05"}'::jsonb, '{}', %L) $$,
    (select id from ev), (select updated_at from ev)),
  'P0001', 'forbidden', 'non-creator cannot edit');
delete from public.events where id = (select id from ev);
select tests.logout();
select is((select count(*) from public.events where id = (select id from ev)), 1::bigint,
  'non-creator delete affects no rows');

-- Stale edits conflict (Review Focus 5)
select tests.login_as('mum');
select throws_ok(
  format($$ select public.update_event(%L, '{"title":"Dinner 2","all_day":true,"start_date":"2026-12-05"}'::jsonb, '{}', %L) $$,
    (select id from ev), '2000-01-01T00:00:00Z'),
  'P0001', 'conflict:stale', 'update_event with stale if_updated_at raises conflict');
select lives_ok(
  format($$ select public.update_event(%L, '{"title":"Family dinner","all_day":true,"start_date":"2026-12-06"}'::jsonb, array[%L]::uuid[], %L) $$,
    (select id from ev), tests.uid('dad'), (select updated_at from ev)),
  'creator edits with the current version');

select tests.login_as('stranger');
select is((select count(*) from public.events), 0::bigint, 'non-member reads no events');

select * from finish();
rollback;
