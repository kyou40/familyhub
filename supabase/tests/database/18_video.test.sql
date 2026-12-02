begin;
select plan(7);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.create_user('stranger');
select tests.login_as('mum');
select public.create_family('Video family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));
select tests.login_as('stranger');
select public.create_family('Other video family', 'color', 'rose');

reset role;
create temp table p on commit drop as
  select (select id from public.families where name = 'Video family') as fam,
         (select id from public.families where name = 'Video family')::text || '/' || tests.uid('mum')::text || '/clip' as mine,
         (select id from public.families where name = 'Video family')::text || '/' || tests.uid('dad')::text || '/clip' as dads;
grant select on p to authenticated;
-- Stand-ins for files uploaded through the Storage API.
insert into storage.objects (bucket_id, name, owner) select 'chat-video', mine || '.mp4', tests.uid('mum') from p;
insert into storage.objects (bucket_id, name, owner) select 'chat-video', mine || '_poster.jpg', tests.uid('mum') from p;
insert into storage.objects (bucket_id, name, owner) select 'chat-video', dads || '.mp4', tests.uid('dad') from p;
insert into storage.objects (bucket_id, name, owner) select 'chat-video', dads || '_poster.jpg', tests.uid('dad') from p;

-- DEC-25: a video message needs the author's own uploaded video and poster.
select tests.login_as('mum');
select throws_ok(
  $$ insert into public.chat_messages (family_id, video_path, video_thumb_path, video_ms)
     select fam, dads || '.mp4', dads || '_poster.jpg', 5000 from p $$,
  'P0001', 'validation_error:video_not_uploaded', 'nobody sends another member''s video');
select throws_ok(
  $$ insert into public.chat_messages (family_id, video_path, video_thumb_path, video_ms)
     select fam, mine || '.mp4', mine || '_missing.jpg', 5000 from p $$,
  'P0001', 'validation_error:video_not_uploaded', 'the poster must be uploaded too');
select lives_ok(
  $$ insert into public.chat_messages (family_id, video_path, video_thumb_path, video_ms, video_w, video_h, body)
     select fam, mine || '.mp4', mine || '_poster.jpg', 5000, 1280, 720, '  Beach day  ' from p $$,
  'a member sends a video with a caption');
select is((select body from public.chat_messages where video_path = (select mine || '.mp4' from p)), 'Beach day',
  'the caption is trimmed');

-- Storage access follows the family.
select tests.login_as('dad');
select is((select count(*) from storage.objects where bucket_id = 'chat-video' and name = (select mine || '.mp4' from p)),
  1::bigint, 'family members can play it');
select tests.login_as('stranger');
select is((select count(*) from storage.objects where bucket_id = 'chat-video'), 0::bigint, 'nobody outside the family can');

-- Deleting clears the video.
select tests.login_as('mum');
select public.delete_message((select id from public.chat_messages where video_path = (select mine || '.mp4' from p)));
select is((select count(*) from public.chat_messages where video_path is not null and family_id = (select fam from p)),
  0::bigint, 'deleting a video message clears it');

select * from finish();
rollback;
