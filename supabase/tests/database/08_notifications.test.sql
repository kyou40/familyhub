begin;
select plan(8);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.login_as('mum');
select public.create_family('Tan family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));
-- Dad opts in to chat notifications (FR-093: off by default).
update public.profiles set notification_prefs = notification_prefs || '{"chat": true}'::jsonb where id = auth.uid();

-- A chat message notifies members who opted in, never the author.
select tests.login_as('mum');
insert into public.chat_messages (family_id, body) values (public.my_family_id(), 'Dinner is ready');
select tests.logout();
select is((select count(*) from public.notifications where user_id = tests.uid('dad') and type = 'chat_message'), 1::bigint,
  'dad, who opted in, gets one chat notification');
select is((select count(*) from public.notifications where user_id = tests.uid('mum')), 0::bigint,
  'the author gets none');
select is((select title || ' | ' || body from public.notifications where user_id = tests.uid('dad')),
  'Mum | Dinner is ready', 'title is the author, body the message');

-- Each member reads only their own notifications.
select tests.login_as('mum');
select is((select count(*) from public.notifications), 0::bigint, 'mum cannot read dad''s notifications');
select tests.login_as('dad');
select is((select count(*) from public.notifications), 1::bigint, 'dad reads his own');
select throws_ok($$ update public.notifications set title = 'x' $$, '42501', null, 'only read_at is writable');
select public.mark_all_read();
select is((select count(*) from public.notifications where read_at is null), 0::bigint, 'mark all as read');

-- At most 5 push devices per member.
select public.register_push('https://push.example/' || i, 'p256dh-' || i, 'auth-' || i, 'Device ' || i)
  from generate_series(1, 5) i;
select throws_ok($$ select public.register_push('https://push.example/6', 'k', 'a', 'Device 6') $$,
  'P0001', 'conflict:device_limit', 'a sixth device is refused');

select * from finish();
rollback;
