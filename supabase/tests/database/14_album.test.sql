begin;
select plan(10);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.create_user('stranger');
select tests.login_as('mum');
select public.create_family('Album family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));
select tests.login_as('stranger');
select public.create_family('Stranger family', 'color', 'rose');

reset role;
create temp table p on commit drop as
  select (select id from public.families where name = 'Album family') as fam,
         gen_random_uuid() as photo, gen_random_uuid() as missing;
grant select on p to authenticated;
-- Stand-ins for files uploaded through the Storage API (full size and thumbnail).
insert into storage.objects (bucket_id, name, owner)
select 'family-album', fam::text || '/' || tests.uid('mum')::text || '/' || photo::text || s, tests.uid('mum')
  from p, (values ('.jpg'), ('_thumb.jpg')) v(s);

select tests.login_as('mum');
select throws_ok(format($$ select public.add_album_photo(%L, null, 800, 600) $$, (select missing from p)),
  'P0001', 'validation_error:photo_not_uploaded', 'a photo needs both uploaded files');
select is((public.add_album_photo((select photo from p), '  Beach day  ', 1600, 1200)).caption, 'Beach day',
  'a member adds a photo with a caption');

select tests.login_as('dad');
select is((select count(*) from public.album_photos where id = (select photo from p)), 1::bigint,
  'the family sees the photo');
select is((select count(*) from storage.objects where bucket_id = 'family-album'), 2::bigint,
  'and can open its files');
select throws_ok(format($$ select public.set_album_caption(%L, 'mine now') $$, (select photo from p)),
  'P0001', 'forbidden', 'only the uploader edits the caption');
select throws_ok(format($$ select public.delete_album_photo(%L) $$, (select photo from p)),
  'P0001', 'forbidden', 'only the uploader deletes it');

select tests.login_as('stranger');
select is((select count(*) from public.album_photos), 0::bigint, 'a stranger sees no photos');
select is((select count(*) from storage.objects where bucket_id = 'family-album'), 0::bigint,
  'and no files');

select tests.login_as('mum');
select is(array_length(public.delete_album_photo((select photo from p)), 1), 2,
  'deleting returns both files to remove');
select is((select count(*) from public.album_photos where family_id = (select fam from p)), 0::bigint,
  'the photo is gone');

select * from finish();
rollback;
