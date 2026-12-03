begin;
select plan(10);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.create_user('stranger');
select tests.login_as('mum');
select public.create_family('Find family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));
select tests.login_as('stranger');
select public.create_family('Other find family', 'color', 'rose');

-- Mum's phone has notifications on.
select tests.login_as('mum');
select public.register_push('https://push.example/mum-phone', 'key', 'auth', 'iPhone');

select tests.login_as('dad');
select is((select count(*) from public.family_findable_devices()), 0::bigint,
  'DEC-29: a device cannot be found until its owner switches Find my device on');
select throws_ok($$ select public.set_device_findable('https://push.example/mum-phone', true) $$, 'P0001', 'not_found',
  'only the owner switches it on');

select tests.login_as('mum');
select public.set_device_findable('https://push.example/mum-phone', true);
select public.report_device_location('https://push.example/mum-phone', 3.139, 101.687, 20);
select public.register_push('https://push.example/mum-phone', 'key2', 'auth2', 'iPhone');
select is((select findable from public.push_subscriptions where endpoint = 'https://push.example/mum-phone'), true,
  'renewing the notification keys keeps the choice');

select tests.login_as('dad');
select is((select label || ':' || round(last_lat::numeric, 3) from public.family_findable_devices()), 'iPhone:3.139',
  'family members see the device and where it was last seen');
select tests.login_as('stranger');
select is((select count(*) from public.family_findable_devices()), 0::bigint, 'nobody outside the family does');

-- A find request (made by the Edge Function) is answered by the phone.
reset role;
insert into public.device_finds (family_id, device_id, owner_id, requested_by)
select m.family_id, s.id, s.user_id, tests.uid('dad')
  from public.push_subscriptions s join public.family_members m on m.user_id = s.user_id
 where s.endpoint = 'https://push.example/mum-phone';
select tests.login_as('mum');
select public.mark_device_find('https://push.example/mum-phone', false);
select public.report_device_location('https://push.example/mum-phone', 3.15, 101.7, 15);
select tests.login_as('dad');
select ok((select rang_at is not null and answered_at is not null and round(lat::numeric, 2) = 3.15 from public.device_finds),
  'the asking member sees it rang and where the phone is');
select tests.login_as('stranger');
select is((select count(*) from public.device_finds), 0::bigint, 'find requests stay in the family');

-- Dad cannot report a place for Mum's phone.
select tests.login_as('dad');
select public.report_device_location('https://push.example/mum-phone', 1, 1, 1);
select tests.login_as('mum');
select is((select round(last_lat::numeric, 2) from public.push_subscriptions where endpoint = 'https://push.example/mum-phone'), 3.15::numeric,
  'only the device''s owner reports its place');

-- Switching off clears the last seen place and hides the device.
select public.set_device_findable('https://push.example/mum-phone', false);
select is((select last_lat from public.push_subscriptions where endpoint = 'https://push.example/mum-phone'), null,
  'switching off forgets where it was');
select tests.login_as('dad');
select is((select count(*) from public.family_findable_devices()), 0::bigint, 'and it can no longer be found');

select * from finish();
rollback;
