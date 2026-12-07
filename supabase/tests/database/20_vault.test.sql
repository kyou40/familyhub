begin;
select plan(14);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.create_user('stranger');
select tests.create_user('demo');
select tests.login_as('mum');
select public.create_family('Vault family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));
select tests.login_as('stranger');
select public.create_family('Other vault family', 'color', 'rose');
select tests.login_as('demo');
select public.create_family('Demo vault family', 'color', 'green');

reset role;
update public.profiles set is_demo = true where id = tests.uid('demo');
create temp table ids (name text primary key, id uuid);
grant select, insert on ids to authenticated;

-- DEC-25: Only me by default; shared items are seen by the whole family.
select tests.login_as('mum');
insert into ids select 'private', public.vault_save(null, 'bank', 'Maybank savings', null,
  '{"name": "Tan Mei Ling", "number": "1234 5678 9012", "notes": ""}');
insert into ids select 'shared', public.vault_save(null, 'login', 'Unifi wifi', 'family',
  '{"website": "unifi.com.my", "username": "tanfamily", "password": "S3cret-wifi!"}');
select is((select visibility from public.family_vault_items where id = (select id from ids where name = 'private')), 'private',
  'items are Only me unless shared');
select is(public.vault_reveal((select id from ids where name = 'private')),
  '{"name": "Tan Mei Ling", "number": "1234 5678 9012"}'::jsonb, 'the owner opens it; empty fields are dropped');

reset role;
select is((select position('1234 5678' in encode(secret, 'escape')) from public.family_vault_items
            where id = (select id from ids where name = 'private')), 0, 'the details are stored encrypted');

select tests.login_as('dad');
select is((select count(*) from public.family_vault_items where id = (select id from ids where name = 'private')), 0::bigint,
  'other members do not see a private item');
select throws_ok($$ select public.vault_reveal((select id from ids where name = 'private')) $$, 'P0001', 'not_found',
  'nor can they open it');
select is((select title from public.family_vault_items where id = (select id from ids where name = 'shared')), 'Unifi wifi',
  'a shared item is listed for the family');
select throws_ok($$ select secret from public.family_vault_items $$, '42501', null,
  'nobody can read the encrypted column directly');
select is(public.vault_reveal((select id from ids where name = 'shared')) ->> 'password', 'S3cret-wifi!',
  'family members open a shared item');
select is((select last_opened_by from public.family_vault_items where id = (select id from ids where name = 'shared')),
  tests.uid('dad'), 'and the item records who opened it');
select throws_ok(
  $$ select public.vault_save((select id from ids where name = 'shared'), 'login', 'Mine now', 'family', '{}') $$,
  'P0001', 'not_found', 'only the owner changes an item');
select throws_ok($$ select public.vault_delete((select id from ids where name = 'shared')) $$, 'P0001', 'not_found',
  'only the owner removes an item');

select tests.login_as('stranger');
select is((select count(*) from public.family_vault_items), 0::bigint, 'nobody outside the family sees anything');

select tests.login_as('mum');
select throws_ok($$ select public.vault_save(null, 'other', 'X', null, '{"pin": "1234"}') $$, 'P0001',
  'validation_error:vault_fields', 'only the known fields are stored');

select tests.login_as('demo');
-- DEC-58: a demo account can save too; the nightly reset wipes it (39_demo_vault).
select lives_ok($$ select public.vault_save(null, 'other', 'X', null, '{"notes": "hi"}') $$,
  'a demo account can store items in its family');

select * from finish();
rollback;
