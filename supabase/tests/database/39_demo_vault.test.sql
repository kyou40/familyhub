-- DEC-58: the demo family can use the Family database. What visitors save is wiped by the
-- nightly reset, which puts back three sample items; other families are untouched.
begin;
select plan(8);

select tests.create_user('demomum');
select tests.create_user('demodad');
select tests.create_user('demokid');
select tests.create_user('realmum');
update public.profiles set is_demo = true where id in (tests.uid('demomum'), tests.uid('demodad'), tests.uid('demokid'));
select tests.login_as('demomum');
select public.create_family('Demo family', 'emoji', '🏡');
create temp table inv on commit drop as select * from public.create_invite();
insert into inv select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('demodad');
select public.accept_invite((select code from inv limit 1));
select tests.login_as('demokid');
select public.accept_invite((select code from inv offset 1 limit 1));
create temp table demo on commit drop as select public.my_family_id() as fam;
grant select on demo to authenticated;

-- A demo member can save to the Family database.
select tests.login_as('demodad');
select lives_ok(
  $$ select public.vault_save(null, 'other', 'Something a visitor saved', 'family', '{"notes":"typed by a visitor"}') $$,
  'a demo member can save an item');

-- A real family's item, which the reset must not touch.
select tests.login_as('realmum');
select public.create_family('Real family', 'color', 'sky');
select public.vault_save(null, 'other', 'Real item', 'private', '{"notes":"keep me"}');
select tests.logout();

select public.reset_demo_family();
select is((select count(*) from public.family_vault_items where title = 'Something a visitor saved'), 0::bigint,
  'what visitors saved is gone after the nightly reset');
select is((select count(*) from public.family_vault_items v where v.family_id = (select fam from demo)), 3::bigint,
  'the 3 sample items are back');
select is((select count(*) from public.family_vault_items v where v.family_id = (select fam from demo) and v.visibility = 'family'),
  2::bigint, 'two of them are shared with the family');
select is((select count(*) from public.family_vault_items where title = 'Real item'), 1::bigint,
  'a real family''s items are untouched');

-- The samples open like any item; a shared one is readable by another member.
select tests.login_as('demokid');
select is(
  (public.vault_reveal((select id from public.family_vault_items where title = 'Home Wi-Fi')) ->> 'username'),
  'TanFamily_5G', 'a shared sample opens for another member');
select throws_ok(
  format($$ select public.vault_reveal(%L) $$, (select id from public.family_vault_items v where v.family_id = (select fam from demo) and v.visibility = 'private' limit 1)),
  'P0001', 'not_found', 'Mum''s private sample stays hers');

-- Running the reset twice still leaves three.
select tests.logout();
select public.reset_demo_family();
select is((select count(*) from public.family_vault_items v where v.family_id = (select fam from demo)), 3::bigint,
  'a second reset still leaves 3 samples');

select * from finish();
rollback;
