begin;
select plan(11);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.create_user('kid');
select tests.login_as('mum');
select public.create_family('Tan family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
insert into inv select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv limit 1));
select tests.login_as('kid');
select public.accept_invite((select code from inv offset 1 limit 1));

-- TS-17: only the chosen viewers read a position (FR-084).
select tests.login_as('mum');
select is((select count(*) from public.location_shares), 0::bigint, 'nothing is shared by default (FR-078)');
select throws_ok($$ select public.start_location_share('{}'::uuid[], '1h', 3.1, 101.6, 20) $$,
  'P0001', 'validation_error:viewers', 'at least one viewer is required (FR-079)');
select lives_ok(format($$ select public.start_location_share(array[%L]::uuid[], '1h', 3.1, 101.6, 20) $$, tests.uid('dad')),
  'mum starts sharing with dad');
select is((select count(*) from public.location_shares), 1::bigint, 'the sharer reads her own share');
select tests.login_as('dad');
select is((select count(*) from public.location_shares), 1::bigint, 'the viewer reads it');
select tests.login_as('kid');
select is((select count(*) from public.location_shares), 0::bigint, 'a member who is not a viewer reads nothing');

-- Updates closer than 55 seconds are ignored (FR-080).
select tests.login_as('mum');
select public.update_location(3.2, 101.7, 15);
select is((select lat from public.location_shares where user_id = auth.uid()), 3.1::double precision,
  'an update within 55 seconds is ignored');

select public.stop_location_share();
select tests.logout();
select is((select count(*) from public.location_shares), 0::bigint, 'stop deletes the position (FR-083)');

-- C.4 rule 2: dad leaving removes his viewer rows, keeps his messages without author,
-- and drops him from event participants.
select tests.login_as('mum');
select public.start_location_share(array[tests.uid('dad')], '1h', 3.1, 101.6, 20);
create temp table ev on commit drop as
  select * from public.create_event('{"title":"Dinner","all_day":true,"start_date":"2026-12-05"}'::jsonb, array[tests.uid('dad')]);
grant select on ev to authenticated;
select tests.login_as('dad');
insert into public.chat_messages (family_id, body) values (public.my_family_id(), 'On my way home');
select public.leave_family();
select tests.logout();
select is((select count(*) from public.location_viewers where viewer_id = tests.uid('dad')), 0::bigint,
  'leave_family cascades per C.4 rule 2: viewer rows go');
select is((select author_id from public.chat_messages where body = 'On my way home' and family_id = (select family_id from ev)), null,
  'his messages stay, attributed to Former member');
select is((select count(*) from public.event_participants where event_id = (select id from ev)), 0::bigint,
  'he drops out of event participants');

select * from finish();
rollback;
