begin;
select plan(8);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.create_user('demo');
select tests.login_as('mum');
select public.create_family('Tan family', 'color', 'sky');
create temp table fam on commit drop as select public.my_family_id() as id;
create temp table inv on commit drop as select * from public.create_invite();
grant select on fam, inv to authenticated;
insert into public.chat_messages (family_id, body) values ((select id from fam), 'From mum');
select tests.login_as('dad');
select public.accept_invite((select code from inv));

select tests.login_as('mum');
select is(public.verify_password('wrong-one1'), false, 'wrong password does not verify');
select is(public.verify_password('password1'), true, 'right password verifies');
select throws_ok($$ select public.delete_my_account('wrong-one1') $$,
  'P0001', 'validation_error:password', 'deletion needs the password');

select public.delete_my_account('password1');
select tests.logout();
select is((select count(*) from public.profiles where id = tests.uid('mum')), 0::bigint, 'profile deleted');
select ok((select author_id is null from public.chat_messages where body = 'From mum'),
  'messages stay as Former member (AC-1.5)');
select is((select count(*) from public.families where id = (select id from fam)), 1::bigint,
  'family stays while a member remains');

select tests.login_as('dad');
select public.delete_my_account('password1');
select tests.logout();
select is((select count(*) from public.families where id = (select id from fam)), 0::bigint,
  'last member deleting the account deletes the family (FR-009)');

update public.profiles set is_demo = true where id = tests.uid('demo');
select tests.login_as('demo');
select throws_ok($$ select public.delete_my_account('password1') $$,
  'P0001', 'forbidden:demo', 'demo accounts cannot delete themselves');

select * from finish();
rollback;
