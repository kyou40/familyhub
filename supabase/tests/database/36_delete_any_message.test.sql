-- DEC-53: any member can delete a chat message, and the message records who deleted it.
-- The app hides a message its own author deleted, for everyone, and shows "Message deleted
-- by …" when someone else deleted it.
begin;
select plan(8);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.create_user('stranger');
select tests.login_as('mum');
select public.create_family('Delete family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));

select tests.login_as('mum');
create temp table msg on commit drop as select 'x'::text as k, null::uuid as id where false;
grant all on msg to authenticated;
insert into public.chat_messages (family_id, body) values (public.my_family_id(), 'hello'), (public.my_family_id(), 'oops');
insert into msg select 'hello', id from public.chat_messages where body = 'hello';
insert into msg select 'oops', id from public.chat_messages where body = 'oops';
insert into msg select 'system', id from public.chat_messages where kind = 'system' limit 1;
select tests.login_as('dad');
insert into public.chat_messages (family_id, body) values (public.my_family_id(), 'hi');
insert into msg select 'hi', id from public.chat_messages where body = 'hi';

-- Mum deletes her own message.
select tests.login_as('mum');
select public.delete_message((select id from msg where k = 'oops'));
select is((select deleted_by = tests.uid('mum') from public.chat_messages where id = (select id from msg where k = 'oops')), true,
  'her own message records that she deleted it');

-- Dad deletes Mum's message.
select tests.login_as('dad');
select lives_ok(format($$ select public.delete_message(%L) $$, (select id from msg where k = 'hello')),
  'a member can delete someone else''s message');
select results_eq(
  format($$ select deleted_at is not null, body is null, deleted_by = %L from public.chat_messages where id = %L $$,
    tests.uid('dad'), (select id from msg where k = 'hello')),
  $$ values (true, true, true) $$,
  'it is emptied and records that Dad deleted it');
select is((select deleted_by = tests.uid('dad') from public.chat_messages where id = (select id from msg where k = 'hello')), true,
  'members can read who deleted it');

-- Deleting again keeps the first deleter.
select tests.login_as('mum');
select public.delete_message((select id from msg where k = 'hello'));
select is((select deleted_by = tests.uid('dad') from public.chat_messages where id = (select id from msg where k = 'hello')), true,
  'deleting it again changes nothing');

-- A system line cannot be deleted; a non-member cannot delete.
select throws_ok(format($$ select public.delete_message(%L) $$, (select id from msg where k = 'system')),
  'P0001', 'forbidden', 'system lines cannot be deleted');
select tests.login_as('stranger');
select throws_ok(format($$ select public.delete_message(%L) $$, (select id from msg where k = 'hi')),
  'P0001', 'not_found', 'a non-member cannot delete');
reset role;
select is((select deleted_at from public.chat_messages where id = (select id from msg where k = 'hi')), null,
  'Dad''s message is still there');

select * from finish();
rollback;
