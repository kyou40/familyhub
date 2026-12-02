begin;
select plan(10);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.create_user('kid');
select tests.create_user('stranger');
select tests.login_as('mum');
select public.create_family('Mention family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));
select tests.login_as('mum');
create temp table inv2 on commit drop as select * from public.create_invite();
grant select on inv2 to authenticated;
select tests.login_as('kid');
select public.accept_invite((select code from inv2));

reset role;
create temp table p on commit drop as
  select (select id from public.families where name = 'Mention family') as fam;
grant select on p to authenticated;
-- Kid wants every chat message as a notification.
update public.profiles set notification_prefs = notification_prefs || '{"chat": true}'::jsonb where id = tests.uid('kid');

-- Mentions keep only other members of the family.
select tests.login_as('mum');
insert into public.chat_messages (family_id, body, mentions)
select fam, '@Dad where are you?', array[tests.uid('dad'), tests.uid('stranger'), tests.uid('mum')] from p;
select is((select mentions from public.chat_messages where body = '@Dad where are you?' and family_id = (select fam from p)), array[tests.uid('dad')],
  'mentions keep only other family members');

reset role;
select is((select type from public.notifications where user_id = tests.uid('dad')
            and dedupe_key = 'chat:' || (select id from public.chat_messages where body = '@Dad where are you?' and family_id = (select fam from p))),
  'chat_mention', 'the mentioned member is told, even with chat alerts off');
select is((select title from public.notifications where user_id = tests.uid('dad') and type = 'chat_mention'
            and dedupe_key = 'chat:' || (select id from public.chat_messages where body = '@Dad where are you?' and family_id = (select fam from p))),
  (select display_name from public.profiles where id = tests.uid('mum')) || ' mentioned you', 'the alert says who mentioned them');
select is((select type from public.notifications where user_id = tests.uid('kid')
            and dedupe_key = 'chat:' || (select id from public.chat_messages where body = '@Dad where are you?' and family_id = (select fam from p))),
  'chat_message', 'others keep the normal chat alert rule');

-- Regression: a voice message notifies members who want chat alerts (no text to copy).
insert into storage.objects (bucket_id, name, owner)
select 'chat-voice', fam::text || '/' || tests.uid('mum')::text || '/v.webm', tests.uid('mum') from p;
select tests.login_as('mum');
select lives_ok($$ insert into public.chat_messages (family_id, voice_path, voice_ms)
  select fam, fam::text || '/' || auth.uid()::text || '/v.webm', 3000 from p $$,
  'a voice message sends while someone has chat alerts on');

-- A location request card: only the asked member answers it.
reset role;
insert into public.ai_suggestions (family_id, source_message_id, kind, title, details, dedupe_key)
select fam, (select id from public.chat_messages where body = '@Dad where are you?' and family_id = (select fam from p)), 'location_request',
       'Share your location', jsonb_build_object('person_id', tests.uid('dad'), 'asker_id', tests.uid('mum')), 'loc:test'
  from p;
create temp table card on commit drop as select id from public.ai_suggestions where dedupe_key = 'loc:test';
grant select on card to authenticated;

select tests.login_as('mum');
select throws_ok(format($$ select public.answer_location_request(%L, true) $$, (select id from card)),
  'P0001', 'forbidden:not_asked', 'the asker cannot answer for Dad');
select throws_ok(format($$ select public.dismiss_suggestion(%L) $$, (select id from card)),
  'P0001', 'forbidden:not_asked', 'nor dismiss the card for him');
select tests.login_as('kid');
select is((select count(*) from public.ai_suggestions where id = (select id from card)), 1::bigint,
  'the family can see the card');
select tests.login_as('dad');
select is((public.answer_location_request((select id from card), true)).status, 'accepted',
  'Dad answers that he shared');
select throws_ok(format($$ select public.answer_location_request(%L, false) $$, (select id from card)),
  'P0001', 'conflict:already_acted', 'the first answer stands');

select * from finish();
rollback;
