begin;
select plan(7);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.create_user('stranger');
select tests.login_as('mum');
select public.create_family('Places family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));
select tests.login_as('stranger');
select public.create_family('Other places family', 'color', 'rose');

-- DEC-25: any member adds a place; everyone in the family sees it.
select tests.login_as('mum');
create temp table pl on commit drop as
  select * from public.save_place(null, '  Grandma''s house ', 'home', null, 3.139, 101.687, 'Jalan Ampang, Kuala Lumpur');
grant select on pl to authenticated;
select is((select name from pl), 'Grandma''s house', 'the name is trimmed');

select tests.login_as('dad');
select is((select count(*) from public.family_places where id = (select id from pl)), 1::bigint, 'other members see it');
select lives_ok(
  $$ select public.save_place((select id from pl), 'Grandma', 'heart', 'Gate code at the side', 3.14, 101.69, null) $$,
  'another member can change it');
select is((select note from public.family_places where id = (select id from pl)), 'Gate code at the side', 'the change is saved');

select tests.login_as('stranger');
select is((select count(*) from public.family_places), 0::bigint, 'nobody outside the family sees it');
select throws_ok($$ select public.delete_place((select id from pl)) $$, 'P0001', 'not_found',
  'nobody outside the family can remove it');

select tests.login_as('dad');
select public.delete_place((select id from pl));
select is((select count(*) from public.family_places where id = (select id from pl)), 0::bigint, 'a member removes it');

select * from finish();
rollback;
