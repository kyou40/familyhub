begin;
select plan(17);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.create_user('stranger');
select tests.login_as('mum');
select public.create_family('Extras family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));
select tests.login_as('stranger');
select public.create_family('Other family', 'color', 'rose');
insert into public.chat_messages (family_id, body) values (public.my_family_id(), 'elsewhere');

reset role;
create temp table ids on commit drop as
  select (select id from public.families where name = 'Extras family') as fam,
         (select id from public.chat_messages where body = 'elsewhere') as other_msg;
grant select on ids to authenticated;

select tests.login_as('mum');
insert into public.chat_messages (family_id, body) values ((select fam from ids), 'Dinner at 7?');
create temp table m on commit drop as
  select id from public.chat_messages where body = 'Dinner at 7?' and family_id = (select fam from ids);
grant select on m to authenticated;

-- Replies
select tests.login_as('dad');
insert into public.chat_messages (family_id, body, reply_to_id)
values ((select fam from ids), 'Yes!', (select id from m));
select is((select reply_to_id from public.chat_messages where body = 'Yes!'), (select id from m),
  'a reply keeps the message it quotes');
insert into public.chat_messages (family_id, body, reply_to_id)
values ((select fam from ids), 'Sneaky', (select other_msg from ids));
select is((select reply_to_id from public.chat_messages where body = 'Sneaky'), null,
  'a reply cannot quote another family''s message');

-- Seen: members read each other''s read markers, strangers do not
select public.mark_chat_read(now());
select tests.login_as('mum');
select is((select count(*) from public.chat_reads where user_id = tests.uid('dad')), 1::bigint,
  'a member sees how far the others have read');
select tests.login_as('stranger');
select is((select count(*) from public.chat_reads where user_id = tests.uid('dad')), 0::bigint,
  'a stranger sees no read markers');

-- Reactions
select tests.login_as('dad');
select is(public.set_reaction((select id from m), '❤️'), '❤️', 'a member reacts');
select is(public.set_reaction((select id from m), '👍'), '👍', 'a new emoji replaces the old one');
select is((select count(*) from public.chat_reactions where message_id = (select id from m)), 1::bigint,
  'one reaction per member per message');
select is(public.set_reaction((select id from m), '👍'), null, 'the same emoji again removes it');
select throws_ok(format($$ select public.set_reaction(%L, '🦄') $$, (select id from m)),
  'P0001', 'validation_error', 'only the six emoji are allowed');
select throws_ok(format($$ select public.set_reaction(%L, '👍') $$, (select other_msg from ids)),
  'P0001', 'not_found', 'nobody reacts to another family''s message');
select throws_ok($$ insert into public.chat_reactions (message_id, family_id, user_id, emoji)
  select id, (select fam from ids), auth.uid(), '👍' from m $$,
  '42501', null, 'reactions are written only through set_reaction');

-- Stars are private
select is(public.toggle_star((select id from m)), true, 'a member stars a message');
select tests.login_as('mum');
select is((select count(*) from public.chat_stars), 0::bigint, 'nobody else sees my stars');
select tests.login_as('dad');
select is(public.toggle_star((select id from m)), false, 'starring again removes the star');

-- Deleting a message clears its reactions and stars
select public.toggle_star((select id from m));
select public.set_reaction((select id from m), '😂');
select tests.login_as('mum');
select public.delete_message((select id from m));
select is((select count(*) from public.chat_reactions where message_id = (select id from m)), 0::bigint,
  'a deleted message loses its reactions');
select tests.login_as('dad');
select is((select count(*) from public.chat_stars where message_id = (select id from m)), 0::bigint,
  'and its stars');

-- Translate is a new AI usage kind
reset role;
select lives_ok(format($$ insert into public.ai_usage (family_id, user_id, kind) values (%L, null, 'translate') $$,
  (select fam from ids)), 'translate is counted in ai_usage');

select * from finish();
rollback;
