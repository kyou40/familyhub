begin;
select plan(9);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.create_user('stranger');
select tests.login_as('mum');
select public.create_family('Voice family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));
select tests.login_as('stranger');
select public.create_family('Stranger family', 'color', 'rose');

reset role;
create temp table p on commit drop as
  select (select id from public.families where name = 'Voice family') as fam,
         (select id from public.families where name = 'Voice family')::text || '/' || tests.uid('mum')::text || '/hello.webm' as mine,
         (select id from public.families where name = 'Voice family')::text || '/' || tests.uid('dad')::text || '/dad.webm' as dads;
grant select on p to authenticated;
-- Stand-ins for files uploaded through the Storage API.
insert into storage.objects (bucket_id, name, owner) select 'chat-voice', mine, tests.uid('mum') from p;
insert into storage.objects (bucket_id, name, owner) select 'chat-voice', dads, tests.uid('dad') from p;

select tests.login_as('mum');
select throws_ok(
  $$ insert into public.chat_messages (family_id, voice_path, voice_ms)
     select fam, fam::text || '/' || auth.uid()::text || '/missing.webm', 1000 from p $$,
  'P0001', 'validation_error:voice_not_found', 'a voice message needs its uploaded file');
select throws_ok(
  $$ insert into public.chat_messages (family_id, voice_path, voice_ms) select fam, dads, 1000 from p $$,
  'P0001', 'validation_error:voice_not_found', 'nobody sends another member''s recording');
select lives_ok(
  $$ insert into public.chat_messages (family_id, voice_path, voice_ms, body) select fam, mine, 4200, 'ignored' from p $$,
  'a member sends a voice message');
select is((select body from public.chat_messages where voice_path = (select mine from p)), null,
  'a voice message has no text');
select throws_ok(
  $$ insert into public.chat_messages (family_id, voice_path, voice_ms) select fam, mine, 130000 from p $$,
  '23514', null, 'voice messages are at most 2 minutes');

-- DEC-24: only the server writes the transcript.
select throws_ok(
  $$ insert into public.chat_messages (family_id, voice_path, voice_ms, voice_text) select fam, mine, 1000, 'fake words' from p $$,
  '42501', null, 'members cannot write a transcript');

-- Storage access follows the family.
select tests.login_as('dad');
select is((select count(*) from storage.objects where bucket_id = 'chat-voice' and name = (select mine from p)),
  1::bigint, 'family members can play it');
select tests.login_as('stranger');
select is((select count(*) from storage.objects where bucket_id = 'chat-voice'), 0::bigint,
  'nobody outside the family can');

-- Deleting clears the voice note.
select tests.login_as('mum');
select public.delete_message((select id from public.chat_messages where voice_path = (select mine from p)));
select is((select count(*) from public.chat_messages where voice_path is not null and family_id = (select fam from p)),
  0::bigint, 'deleting a voice message clears its recording');

select * from finish();
rollback;
