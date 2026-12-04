begin;
select plan(7);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.login_as('mum');
select public.create_family('AI reply family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));

reset role;
create temp table p on commit drop as
  select (select id from public.families where name = 'AI reply family') as fam;
grant select on p to authenticated;

-- DEC-25: "@AI" is a word on its own.
select ok(public.asks_ai('@AI what should we cook?') and public.asks_ai('ok @ai, summarise this'),
  '@AI asks the assistant, in any case');
select ok(not public.asks_ai('@Aisyah dinner?') and not public.asks_ai('mail me at x@ai.com') and not public.asks_ai(null),
  'a longer name or an e-mail address does not');

-- Members cannot post as the assistant.
select tests.login_as('mum');
select throws_ok(
  $$ insert into public.chat_messages (family_id, body, ai) select fam, 'fake answer', true from p $$,
  '42501', null, 'members cannot write an assistant message');
insert into public.chat_messages (family_id, body) select fam, '@AI ideas for dinner?' from p;

-- The Edge Function (service role) posts the answer as a reply.
reset role;
-- Dad has chat alerts off (they are on by default since DEC-30).
update public.profiles set notification_prefs = notification_prefs || '{"chat": false}'::jsonb where id = tests.uid('dad');
select lives_ok(
  $$ insert into public.chat_messages (family_id, body, ai, reply_to_id)
     select fam, 'Try nasi lemak.', true,
            (select id from public.chat_messages where body = '@AI ideas for dinner?' and family_id = fam) from p $$,
  'the server posts the answer');
select is((select author_id from public.chat_messages where body = 'Try nasi lemak.' and family_id = (select fam from p)), null,
  'the answer has no member author');
select is((select title from public.notifications where user_id = tests.uid('mum')
            and dedupe_key = 'chat:' || (select id from public.chat_messages where body = 'Try nasi lemak.' and family_id = (select fam from p))),
  'FamilyHub AI answered you', 'the member who asked is told');
select is((select count(*) from public.notifications where user_id = tests.uid('dad')
            and dedupe_key = 'chat:' || (select id from public.chat_messages where body = 'Try nasi lemak.' and family_id = (select fam from p))),
  0::bigint, 'others follow their chat alert setting (off here)');
select * from finish();
rollback;
