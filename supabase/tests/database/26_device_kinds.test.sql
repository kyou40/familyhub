begin;
select plan(8);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.login_as('mum');
select public.create_family('Kinds family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));

-- DEC-32: Mum registers her phone and her laptop; both can be found.
select tests.login_as('mum');
select public.register_push('https://push.example/mum-phone', 'k', 'a', 'Chrome on Android', 'phone');
select public.register_push('https://push.example/mum-laptop', 'k', 'a', 'Edge on Windows', 'computer');
select public.set_device_findable('https://push.example/mum-phone', true);
select public.set_device_findable('https://push.example/mum-laptop', true);

select tests.login_as('dad');
select is((select string_agg(kind || ':' || label, ',' order by kind) from public.family_findable_devices()),
  'computer:Edge on Windows,phone:Chrome on Android', 'one account can have several devices, each with its kind');

select tests.login_as('mum');
select lives_ok($$ select public.rename_my_device((select id from public.push_subscriptions where endpoint = 'https://push.example/mum-laptop'), '  Work laptop  ') $$,
  'the owner names a device');
select public.register_push('https://push.example/mum-laptop', 'k2', 'a2', 'Edge on Windows', 'computer');
select is((select label from public.push_subscriptions where endpoint = 'https://push.example/mum-laptop'), 'Work laptop',
  'the name stays when the browser registers again');
select throws_ok($$ select public.rename_my_device((select id from public.push_subscriptions where endpoint = 'https://push.example/mum-laptop'), '   ') $$,
  'P0001', 'validation_error:label', 'a name cannot be blank');
select lives_ok($$ select public.register_push('https://push.example/mum-old', 'k', 'a', 'Old phone') $$,
  'registering without a kind still works');
select is((select kind from public.push_subscriptions where endpoint = 'https://push.example/mum-old'), null,
  'and the kind is left unknown');

select tests.login_as('dad');
select throws_ok($$ select public.rename_my_device((select id from public.family_findable_devices() where label = 'Work laptop'), 'Mine now') $$,
  'P0001', 'not_found', 'nobody else renames it');
select is((select count(*) from public.family_findable_devices() where label = 'Work laptop'), 1::bigint,
  'and its name is unchanged');

select * from finish();
rollback;
