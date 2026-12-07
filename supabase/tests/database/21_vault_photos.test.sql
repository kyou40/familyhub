begin;
select plan(6);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.create_user('stranger');
select tests.login_as('mum');
select public.create_family('Vault photo family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));
select tests.login_as('stranger');
select public.create_family('Other vault photo family', 'color', 'rose');

reset role;
create temp table ids (name text primary key, id uuid, path text);
grant select, insert, update on ids to authenticated;

select tests.login_as('mum');
insert into ids (name, id) select 'private', public.vault_save(null, 'ic', 'My IC', null, '{"name": "Tan"}');
insert into ids (name, id) select 'shared', public.vault_save(null, 'passport', 'Passport', 'family', '{"name": "Tan"}');
update ids set path = public.my_family_id()::text || '/' || id::text || '/front.jpg';

-- DEC-26: only the owner adds a photo, in the item's own folder.
select lives_ok($$ insert into storage.objects (bucket_id, name, owner)
  select 'family-vault', path, auth.uid() from ids $$, 'the owner adds photos to their items');

select tests.login_as('dad');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner)
  select 'family-vault', replace(path, 'front', 'mine'), auth.uid() from ids where name = 'shared' $$,
  '42501', null, 'other members cannot add photos to someone else''s item');
select public.vault_reveal((select id from ids where name = 'shared'));
select is((select count(*) from storage.objects where bucket_id = 'family-vault' and name = (select path from ids where name = 'shared')),
  1::bigint, 'family members see the photos of a shared item once they open it');
select is((select count(*) from storage.objects where bucket_id = 'family-vault' and name = (select path from ids where name = 'private')),
  0::bigint, 'but not those of a private item');
select tests.login_as('stranger');
select is((select count(*) from storage.objects where bucket_id = 'family-vault'), 0::bigint,
  'nobody outside the family sees any');

-- Making a shared item private hides its photos again.
select tests.login_as('mum');
select public.vault_save((select id from ids where name = 'shared'), 'passport', 'Passport', 'private', '{"name": "Tan"}');
select tests.login_as('dad');
select is((select count(*) from storage.objects where bucket_id = 'family-vault'), 0::bigint,
  'photos follow the item when it becomes Only me');

select * from finish();
rollback;
