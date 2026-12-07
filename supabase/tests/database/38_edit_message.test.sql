-- DEC-56: the author of a typed message (or a photo or video caption) can edit its words.
-- The message records when it was edited; nobody else can edit it.
begin;
select plan(12);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.create_user('stranger');
select tests.login_as('mum');
select public.create_family('Edit family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));

select tests.login_as('mum');
create temp table msg on commit drop as select 'x'::text as k, null::uuid as id where false;
grant all on msg to authenticated;
insert into public.chat_messages (family_id, body) values (public.my_family_id(), 'Add reminder exercise...'), (public.my_family_id(), 'gone');
insert into msg select 'text', id from public.chat_messages where body = 'Add reminder exercise...';
insert into msg select 'gone', id from public.chat_messages where body = 'gone';
insert into msg select 'system', id from public.chat_messages where kind = 'system' limit 1;
select public.delete_message((select id from msg where k = 'gone'));
insert into public.chat_messages (family_id, loc_lat, loc_lng) values (public.my_family_id(), 3.1, 101.6);
insert into msg select 'loc', id from public.chat_messages where loc_lat is not null;

-- The author edits the words.
select lives_ok(
  format($$ select public.edit_message(%L, '  Add reminder me daily exercise  ') $$, (select id from msg where k = 'text')),
  'the author edits their message');
select is((select body from public.chat_messages where id = (select id from msg where k = 'text')),
  'Add reminder me daily exercise', 'the new words are kept, trimmed');
select isnt((select edited_at from public.chat_messages where id = (select id from msg where k = 'text')),
  null, 'the message records that it was edited');

-- The same words again change nothing.
reset role;
update public.chat_messages set edited_at = null where id = (select id from msg where k = 'text');
select tests.login_as('mum');
select public.edit_message((select id from msg where k = 'text'), 'Add reminder me daily exercise');
select is((select edited_at from public.chat_messages where id = (select id from msg where k = 'text')),
  null, 'the same words are not an edit');

select throws_ok(
  format($$ select public.edit_message(%L, '   ') $$, (select id from msg where k = 'text')),
  'P0001', 'validation_error', 'a typed message cannot be emptied');
select throws_ok(
  format($$ select public.edit_message(%L, %L) $$, (select id from msg where k = 'text'), repeat('a', 1001)),
  '23514', null, 'the 1000 character limit holds');
select throws_ok(
  format($$ select public.edit_message(%L, 'x') $$, (select id from msg where k = 'gone')),
  'P0001', 'not_found', 'a deleted message cannot be edited');
select throws_ok(
  format($$ select public.edit_message(%L, 'x') $$, (select id from msg where k = 'system')),
  'P0001', 'forbidden', 'a system line cannot be edited');
select throws_ok(
  format($$ select public.edit_message(%L, 'x') $$, (select id from msg where k = 'loc')),
  'P0001', 'forbidden', 'a location has no words to edit');

-- Nobody else edits it.
select tests.login_as('dad');
select throws_ok(
  format($$ select public.edit_message(%L, 'hacked') $$, (select id from msg where k = 'text')),
  'P0001', 'forbidden', 'another member cannot edit it');
select tests.login_as('stranger');
select throws_ok(
  format($$ select public.edit_message(%L, 'hacked') $$, (select id from msg where k = 'text')),
  'P0001', 'not_found', 'a non-member cannot edit it');
select throws_ok(
  $$ update public.chat_messages set body = 'direct' $$,
  '42501', null, 'nobody updates messages directly');

select * from finish();
rollback;
