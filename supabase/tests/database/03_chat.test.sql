begin;
select plan(13);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.create_user('stranger');
select tests.login_as('mum');
select public.create_family('Tan family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));

-- Validation (Review Focus 2: code points, not bytes)
select tests.login_as('mum');
select lives_ok(
  $$ insert into public.chat_messages (family_id, body) values (public.my_family_id(), repeat('😀', 1000)) $$,
  'body of 1000 emoji is accepted');
select throws_ok(
  $$ insert into public.chat_messages (family_id, body) values (public.my_family_id(), repeat('😀', 1001)) $$,
  '23514', null, '1001 characters rejected');
select throws_ok(
  $$ insert into public.chat_messages (family_id, body) values (public.my_family_id(), E'  \n  ') $$,
  '23514', null, 'blank message rejected after trimming');
select throws_ok(
  $$ insert into public.chat_messages (family_id, body, kind) values (public.my_family_id(), 'x', 'system') $$,
  '42501', null, 'clients cannot write system lines');
select throws_ok(
  $$ insert into public.chat_messages (family_id, body) select public.my_family_id(), 'm' || g from generate_series(1, 31) g $$,
  'P0001', 'rate_limited', '31st message in a minute refused (FR-032)');

-- Non-member (TS-03)
select tests.login_as('stranger');
select is((select count(*) from public.chat_messages), 0::bigint, 'non-member reads no chat');

-- Any member deletes (DEC-53); a non-member cannot.
select tests.login_as('dad');
create temp table one_msg on commit drop as select id from public.chat_messages where kind = 'message' limit 1;
grant select on one_msg to authenticated;
select tests.login_as('stranger');
select throws_ok(
  format($$ select public.delete_message(%L) $$, (select id from one_msg)),
  'P0001', 'not_found', 'a non-member cannot delete');

-- Pins: three pinned, the fourth asks which to unpin
select tests.login_as('mum');
insert into public.chat_messages (family_id, body)
  select public.my_family_id(), 'pin me ' || g from generate_series(1, 4) g;
select public.set_pin(id, true)
  from (select id from public.chat_messages
         where kind = 'message' and body like 'pin me %' order by body limit 3) s;
select tests.login_as('dad');
select throws_ok(
  format($$ select public.set_pin(%L, true) $$,
    (select id from public.chat_messages where body = 'pin me 4')),
  'P0001', 'conflict:pin_limit', 'fourth pin asks which to unpin');
select is((select count(*) from public.chat_messages where kind = 'system' and body like '%pinned a message'),
  3::bigint, 'each pin posts a system line');
select lives_ok(
  format($$ select public.set_pin(%L, true, %L) $$,
    (select id from public.chat_messages where body = 'pin me 4'),
    (select id from public.chat_messages where body = 'pin me 1')),
  'pinning with a replacement unpins the chosen one');

-- Unread count and read marker (FR-025)
select ok(public.chat_unread_count() > 0, 'dad has unread messages from mum');
select public.mark_chat_read(now());
select is(public.chat_unread_count(), 0, 'reading clears the unread count');

-- Family rename posts a system line (FR-012)
select tests.login_as('mum');
update public.families set name = 'Tans' where id = public.my_family_id();
select ok(exists (select 1 from public.chat_messages
                   where kind = 'system' and body like '%renamed the family to Tans'),
  'rename posts a system line');

select * from finish();
rollback;
