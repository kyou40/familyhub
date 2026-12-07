-- DEC-47: the uploader saves an edited (rotated or cropped) photo over the old one.
begin;
select plan(7);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.login_as('mum');
select public.create_family('Edit family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));

reset role;
create temp table p on commit drop as
  select (select id from public.families where name = 'Edit family') as fam,
         gen_random_uuid() as photo, gen_random_uuid() as edited, gen_random_uuid() as missing,
         gen_random_uuid() as dads;
grant select on p to authenticated;
-- Stand-ins for files uploaded through the Storage API: the original, mum's edited copy,
-- and a copy dad uploaded under his own folder.
insert into storage.objects (bucket_id, name, owner)
select 'family-album', fam::text || '/' || tests.uid('mum')::text || '/' || f::text || s, tests.uid('mum')
  from p, (values ('.jpg'), ('_thumb.jpg')) v(s), lateral (values (p.photo), (p.edited)) w(f);
insert into storage.objects (bucket_id, name, owner)
select 'family-album', fam::text || '/' || tests.uid('dad')::text || '/' || dads::text || s, tests.uid('dad')
  from p, (values ('.jpg'), ('_thumb.jpg')) v(s);

select tests.login_as('mum');
select public.add_album_photo((select photo from p), 'Beach', 1600, 1200);

select tests.login_as('dad');
select throws_ok(format($$ select public.replace_album_photo(%L, %L, 1200, 1600) $$,
  (select photo from p), (select dads from p)),
  'P0001', 'forbidden', 'only the uploader saves an edit');

select tests.login_as('mum');
select throws_ok(format($$ select public.replace_album_photo(%L, %L, 1200, 1600) $$,
  (select photo from p), (select missing from p)),
  'P0001', 'validation_error:photo_not_uploaded', 'the edited files must be uploaded first');
select throws_ok(format($$ select public.replace_album_photo(%L, %L, 0, 1600) $$,
  (select photo from p), (select edited from p)),
  'P0001', 'validation_error:size', 'the new size must be real');
select is(
  public.replace_album_photo((select photo from p), (select edited from p), 1200, 1600),
  array[(select fam::text || '/' || tests.uid('mum')::text || '/' || photo::text || '.jpg' from p),
        (select fam::text || '/' || tests.uid('mum')::text || '/' || photo::text || '_thumb.jpg' from p)],
  'saving returns the old files to remove');
select is(
  (select path || ' ' || thumb_path || ' ' || width || 'x' || height from public.album_photos
    where id = (select photo from p)),
  (select fam::text || '/' || tests.uid('mum')::text || '/' || edited::text || '.jpg '
       || fam::text || '/' || tests.uid('mum')::text || '/' || edited::text || '_thumb.jpg 1200x1600' from p),
  'the photo now shows the edited files and size');
select is((select caption from public.album_photos where id = (select photo from p)), 'Beach',
  'the caption and the rest stay');

select ok(not has_function_privilege('anon', 'public.replace_album_photo(uuid, uuid, int, int)', 'EXECUTE'),
  'anon cannot call it');

select * from finish();
rollback;
