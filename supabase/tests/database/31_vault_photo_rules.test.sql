-- Review M7: a shared item's photos open only with a recorded opening, and the photos of
-- an item that is gone (deleted, or its owner left) are queued for removal from storage.
begin;
select plan(8);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.login_as('mum');
select public.create_family('Vault rules family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));

reset role;
create temp table ids (name text primary key, id uuid, path text);
grant select, insert, update on ids to authenticated;
select tests.login_as('mum');
insert into ids (name, id) select 'shared', public.vault_save(null, 'passport', 'Passport', 'family', '{"name": "Tan"}');
insert into ids (name, id) select 'gone', public.vault_save(null, 'ic', 'Old IC', null, '{"name": "Tan"}');
update ids set path = public.my_family_id()::text || '/' || id::text || '/front.jpg';
insert into storage.objects (bucket_id, name, owner) select 'family-vault', path, auth.uid() from ids;

select tests.login_as('dad');
select is((select count(*) from storage.objects where bucket_id = 'family-vault'), 0::bigint,
  'a shared item''s photos stay closed until the member opens the item');
select public.vault_reveal((select id from ids where name = 'shared'));
select is((select count(*) from storage.objects where bucket_id = 'family-vault'), 1::bigint,
  'opening it (which is recorded) lets them see its photos');
select is((select last_opened_by from public.family_vault_items where id = (select id from ids where name = 'shared')),
  tests.uid('dad'), 'and the opening is on the item for its owner to see');
reset role;
update public.vault_openings set opened_at = now() - interval '31 minutes';
select tests.login_as('dad');
select is((select count(*) from storage.objects where bucket_id = 'family-vault'), 0::bigint,
  'half an hour later they must open it again');

select tests.login_as('mum');
select public.vault_delete((select id from ids where name = 'gone'));
reset role;
select is((select count(*) from public.storage_removals
            where bucket = 'family-vault' and prefix = (select regexp_replace(path, '/front\.jpg$', '') from ids where name = 'gone')),
  1::bigint, 'a deleted item''s photo folder is queued for removal');

select tests.login_as('dad');
insert into ids (name, id) select 'dads', public.vault_save(null, 'bank', 'Bank', null, '{"name": "Tan"}');
select public.leave_family();
reset role;
select is((select count(*) from public.storage_removals where prefix like '%/' || (select id from ids where name = 'dads')::text),
  1::bigint, 'so are the folders of items that go when their owner leaves');

select tests.login_as('mum');
select throws_ok($$ select * from public.storage_removals $$, '42501', null, 'members cannot read the removal queue');
select throws_ok($$ select * from public.vault_openings $$, '42501', null, 'or the list of openings');

select * from finish();
rollback;
