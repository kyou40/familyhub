begin;
select plan(5);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.create_user('stranger');
select tests.login_as('mum');
select public.create_family('Tear family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));
select tests.login_as('stranger');
select public.create_family('Other tear family', 'color', 'rose');

select tests.login_as('mum');
create temp table r on commit drop as
  select (select id from public.create_reminder('{"title":"Bins out","category":"other","starts_at":"2026-12-05T12:00:00Z","visibility":"everyone"}'::jsonb)) as shared,
         (select id from public.create_reminder('{"title":"My pills","category":"other","starts_at":"2026-12-05T12:00:00Z"}'::jsonb)) as private;
grant select on r to authenticated;

-- DEC-31: Dad swipes off the shared note; Mum's panel loses it too.
select tests.login_as('dad');
select lives_ok($$ select public.tear_off_reminder((select shared from r), '2026-12-05T12:00:00Z') $$,
  'any member tears off a note everyone can see');
select lives_ok($$ select public.tear_off_reminder((select shared from r), '2026-12-05T12:00:00Z') $$,
  'tearing it twice is harmless');
select tests.login_as('mum');
select is((select torn_by from public.reminder_tear_offs where reminder_id = (select shared from r)), tests.uid('dad'),
  'everyone in the family sees it was torn off, and by whom');
select throws_ok($$ select public.tear_off_reminder((select private from r), '2026-12-05T12:00:00Z') $$, 'P0001', 'not_found',
  'a private reminder only comes off on the device that swiped it');
select tests.login_as('stranger');
select is((select count(*) from public.reminder_tear_offs), 0::bigint, 'nothing leaks outside the family');

select * from finish();
rollback;
