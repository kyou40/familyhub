begin;
select plan(10);

select tests.create_user('dad');
select tests.create_user('stranger');
select tests.create_user('unverified', false);

select isnt((select id from public.profiles where id = tests.uid('dad')), null, 'profile created for new auth user');
select is((select time_zone from public.profiles where id = tests.uid('dad')), 'Asia/Kuala_Lumpur', 'default time zone');
select throws_ok(
  $$ insert into public.profiles(id, display_name, phone) values (gen_random_uuid(), 'A', '+60123456789') $$,
  '23514', null, 'display name shorter than 2 rejected');

select tests.login_as('stranger');
select is((select count(*) from public.profiles), 1::bigint, 'a user reads only their own profile');
select throws_ok($$ update public.profiles set is_demo = true where id = auth.uid() $$,
  '42501', null, 'is_demo is not client-writable');
select is((select count(*) from public.families), 0::bigint, 'no family rows without membership');

select tests.login_as('unverified');
select is(public.is_verified(), false, 'unverified user is not verified');
select tests.login_as('dad');
select is(public.is_verified(), true, 'verified user is verified');

-- DEC-20: phone is not collected at sign-up in v0; a confirmed email is enough.
select tests.logout();
select tests.create_user('emailonly');
update auth.users set phone = null, phone_confirmed_at = null where id = tests.uid('emailonly');
select tests.login_as('emailonly');
select is(public.is_verified(), true, 'confirmed email without a phone is verified');
select tests.logout();
select tests.create_user('phoneonly', false);
update auth.users set phone_confirmed_at = now() where id = tests.uid('phoneonly');
select tests.login_as('phoneonly');
select is(public.is_verified(), false, 'a confirmed phone without a confirmed email is not verified');

select * from finish();
rollback;
