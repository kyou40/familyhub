begin;
select plan(6);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.create_user('stranger');
select tests.login_as('mum');
select public.create_family('Theme family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));
select tests.login_as('stranger');
select public.create_family('Other theme family', 'color', 'rose');

-- DEC-30: chat alerts are on for new accounts.
reset role;
select is((select (notification_prefs->>'chat')::boolean from public.profiles where id = tests.uid('dad')), true,
  'chat messages notify by default');

-- The theme is the family's: any member sets it, everyone gets it.
select tests.login_as('dad');
update public.families set theme = 'mint' where id = public.my_family_id();
select tests.login_as('mum');
select is((select theme from public.families where id = public.my_family_id()), 'mint', 'a member sets the family theme');
select throws_ok($$ update public.families set theme = 'neon' where id = public.my_family_id() $$, '23514', null,
  'only the offered themes');

-- Account emails are visible inside the family only.
select is((select count(*) from public.family_member_emails()), 2::bigint, 'members see the family''s login emails');
select ok((select bool_and(email is not null) from public.family_member_emails()), 'each with its email');
select tests.login_as('stranger');
select is((select count(*) from public.family_member_emails() where user_id in (tests.uid('mum'), tests.uid('dad'))), 0::bigint,
  'nobody outside the family sees them');

select * from finish();
rollback;
