begin;
select plan(8);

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

select * from finish();
rollback;
