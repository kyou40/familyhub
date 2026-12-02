begin;
select plan(15);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.create_user('stranger');
select tests.login_as('mum');
select public.create_family('Photo family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));
select tests.login_as('stranger');
select public.create_family('Other photo family', 'color', 'rose');
select public.create_album_folder('Not yours');

reset role;
create temp table p on commit drop as
  select (select id from public.families where name = 'Photo family') as fam,
         (select id from public.album_folders where name = 'Not yours') as other_folder,
         gen_random_uuid() as photo;
grant select on p to authenticated;
insert into storage.objects (bucket_id, name, owner)
select 'chat-photo', fam::text || '/' || tests.uid('dad')::text || '/pic' || s, tests.uid('dad')
  from p, (values ('.jpg'), ('_thumb.jpg')) v(s);
insert into storage.objects (bucket_id, name, owner)
select 'family-album', fam::text || '/' || tests.uid('mum')::text || '/' || photo::text || s, tests.uid('mum')
  from p, (values ('.jpg'), ('_thumb.jpg')) v(s);

-- Location messages
select tests.login_as('dad');
select lives_ok($$ insert into public.chat_messages (family_id, loc_lat, loc_lng, loc_label, body)
  select fam, 3.1579, 101.7116, '  Jalan Ampang, Kuala Lumpur  ', 'ignored' from p $$,
  'a member posts a location');
select is((select loc_label from public.chat_messages where loc_lat = 3.1579 and family_id = (select fam from p)),
  'Jalan Ampang, Kuala Lumpur', 'the address is one trimmed line');
select is((select body from public.chat_messages where loc_lat = 3.1579 and family_id = (select fam from p)), null,
  'a location message has no text');
select throws_ok($$ insert into public.chat_messages (family_id, loc_lat) select fam, 3.1 from p $$,
  'P0001', 'validation_error:location', 'a location needs both coordinates');

-- Photo messages
select lives_ok($$ insert into public.chat_messages (family_id, photo_path, photo_thumb_path, photo_w, photo_h, body)
  select fam, fam::text || '/' || auth.uid()::text || '/pic.jpg', fam::text || '/' || auth.uid()::text || '/pic_thumb.jpg',
         1600, 1200, '  At the beach  ' from p $$,
  'a member sends a photo with a caption');
select is((select body from public.chat_messages where photo_path is not null and family_id = (select fam from p)),
  'At the beach', 'the caption is kept');
select tests.login_as('mum');
select throws_ok($$ insert into public.chat_messages (family_id, photo_path, photo_thumb_path, photo_w, photo_h)
  select fam, fam::text || '/' || tests.uid('dad')::text || '/pic.jpg', fam::text || '/' || tests.uid('dad')::text || '/pic_thumb.jpg',
         10, 10 from p $$,
  'P0001', 'validation_error:photo_not_uploaded', 'nobody sends another member''s upload');
select is((select count(*) from storage.objects where bucket_id = 'chat-photo'), 2::bigint,
  'the family can open chat photos');
select tests.login_as('stranger');
select is((select count(*) from storage.objects where bucket_id = 'chat-photo'), 0::bigint,
  'nobody outside the family can');

-- Deleting clears a photo
select tests.login_as('dad');
select public.delete_message((select id from public.chat_messages where photo_path is not null and family_id = (select fam from p)));
select is((select count(*) from public.chat_messages where photo_path is not null and family_id = (select fam from p)),
  0::bigint, 'deleting a photo message clears the photo');

-- Album folders
select tests.login_as('mum');
create temp table f on commit drop as select (public.create_album_folder('  Beach trip  ')).*;
grant select on f to authenticated;
select is((select name from f), 'Beach trip', 'a member creates a folder');
select throws_ok(format($$ select public.add_album_photo(%L, null, 800, 600, %L) $$,
  (select photo from p), (select other_folder from p)),
  'P0001', 'not_found', 'nobody adds to another family''s folder');
select is((public.add_album_photo((select photo from p), null, 800, 600, (select id from f))).folder_id, (select id from f),
  'a photo goes straight into a folder');
select tests.login_as('dad');
select public.delete_album_folder((select id from f));
select is((select folder_id from public.album_photos where id = (select photo from p)), null,
  'removing a folder keeps its photos in All photos');
select tests.login_as('stranger');
select is((select count(*) from public.album_folders where family_id = (select fam from p)), 0::bigint,
  'a stranger sees no folders');

select * from finish();
rollback;
