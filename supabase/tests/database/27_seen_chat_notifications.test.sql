begin;
select plan(6);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.login_as('mum');
select public.create_family('Seen family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));

reset role;
update public.profiles set notification_prefs = coalesce(notification_prefs, '{}'::jsonb) || '{"chat": true}'::jsonb
 where id in (tests.uid('mum'), tests.uid('dad'));
create temp table p on commit drop as
  select (select id from public.families where name = 'Seen family') as fam;
grant select on p to authenticated;

-- Mum writes twice; Dad writes once (Mum is told about his).
select tests.login_as('mum');
insert into public.chat_messages (family_id, body) select fam, 'Dinner at 7' from p;
insert into public.chat_messages (family_id, body, mentions) select fam, 'Dad, bring the cake', array[tests.uid('dad')] from p;
select tests.login_as('dad');
insert into public.chat_messages (family_id, body) select fam, 'On my way' from p;

reset role;
update public.chat_messages set created_at = now() - interval '10 minutes' where body = 'Dinner at 7';
update public.chat_messages set created_at = now() - interval '5 minutes' where body = 'Dad, bring the cake';
insert into public.notifications (user_id, type, title, dedupe_key)
values (tests.uid('dad'), 'reminder_due', 'Bins out', 'reminder:seen-test');

-- DEC-33: Dad has seen the chat up to 8 minutes ago.
select tests.login_as('dad');
select public.mark_chat_read(now() - interval '8 minutes');
select is((select read_at is not null from public.notifications where title = 'Mum' and body = 'Dinner at 7'), true,
  'a message I have seen no longer shows as unread in Notifications');
select is((select count(*) from public.notifications where type in ('chat_message', 'chat_mention') and read_at is null), 1::bigint,
  'a message I have not reached yet still does');

select public.mark_chat_read(now());
select is((select count(*) from public.notifications where type in ('chat_message', 'chat_mention') and read_at is null), 0::bigint,
  'once I read to the newest message, every chat notice is read, mentions too');
select is((select read_at from public.notifications where dedupe_key = 'reminder:seen-test'), null,
  'reminder notices are left alone');

select tests.login_as('mum');
select is((select count(*) from public.notifications where read_at is null and body = 'On my way'), 1::bigint,
  'Dad reading the chat does not mark anything read for Mum');

select tests.login_as('dad');
select lives_ok($$ select public.mark_chat_read(now() - interval '1 hour') $$, 'going back in time changes nothing');

select * from finish();
rollback;
