-- DEC-53: when Dad deletes Mum's photo message, he may remove its file too; a file a
-- message still shows cannot be removed by anyone but its owner.
begin;
select plan(3);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.login_as('mum');
select public.create_family('Files family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));

reset role;
create temp table p on commit drop as
  select f.id::text || '/' || tests.uid('mum')::text || '/a.jpg' as used,
         f.id::text || '/' || tests.uid('mum')::text || '/b.jpg' as gone
    from public.families f where f.name = 'Files family';
grant select on p to authenticated;
insert into storage.objects (bucket_id, name) select 'chat-photo', used from p union all select 'chat-photo', gone from p;
-- Set up directly, past the upload checks (this test is about the delete rule).
set local session_replication_role = replica;
insert into public.chat_messages (family_id, author_id, kind, photo_path, photo_thumb_path, photo_w, photo_h)
  select f.id, tests.uid('mum'), 'message', (select used from p), (select used from p), 100, 100 from public.families f where f.name = 'Files family';

set local session_replication_role = origin;
select tests.login_as('dad');
select is(public.chat_file_unused((select gone from p)), true, 'a file no message shows is unused');
select is(public.chat_file_unused((select used from p)), false, 'a file a message shows is in use');
select ok(
  exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'chat_files_delete_unused'),
  'members may remove unused chat files');

select * from finish();
rollback;
