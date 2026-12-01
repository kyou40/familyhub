begin;
select plan(9);

-- Retention (G.5): 12 months for chat, history and audit; 30 days for cards,
-- notifications, delivery logs and AI usage; done one-offs after 30 days.
select tests.create_user('mum');
select tests.login_as('mum');
select public.create_family('Retention family', 'color', 'sky');
insert into public.chat_messages (family_id, body) values
  (public.my_family_id(), 'Thirteen months old'), (public.my_family_id(), 'Eleven months old');
select tests.logout();
update public.chat_messages set created_at = now() - interval '13 months' where body = 'Thirteen months old';
update public.chat_messages set created_at = now() - interval '11 months' where body = 'Eleven months old';
insert into public.notifications (user_id, type, title, dedupe_key, created_at)
values (tests.uid('mum'), 'chat_message', 'Old', 'old:1', now() - interval '31 days'),
       (tests.uid('mum'), 'chat_message', 'New', 'new:1', now() - interval '29 days');

select ok((public.run_retention()) ? 'chat_messages', 'run_retention reports what it deleted');
select is((select count(*) from public.chat_messages where body = 'Thirteen months old'), 0::bigint,
  'a chat message 13 months old is deleted');
select is((select count(*) from public.chat_messages where body = 'Eleven months old'), 1::bigint,
  'one 11 months old is kept');
select is((select string_agg(title, ',' order by title) from public.notifications where user_id = tests.uid('mum')),
  'New', 'notifications older than 30 days go');

-- The demo family: three demo members; the nightly reset restores the seed.
select tests.create_user('demomum');
select tests.create_user('demodad');
select tests.create_user('demokid');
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
insert into public.chat_messages (family_id, body) values (public.my_family_id(), 'Something a visitor typed');
select tests.logout();

select public.reset_demo_family();
select is((select count(*) from public.chat_messages m join public.families f on f.id = m.family_id
            where f.name = 'Demo family' and m.kind = 'message'), 6::bigint,
  'reset_demo_family leaves exactly the 6 seed messages');
select is((select count(*) from public.chat_messages where body = 'Something a visitor typed'), 0::bigint,
  'what visitors typed is gone');
select is((select count(*) from public.reminders r join public.families f on f.id = r.family_id where f.name = 'Demo family'),
  3::bigint, 'the 3 seed reminders are back');
select is((select count(*) from public.events e join public.families f on f.id = e.family_id where f.name = 'Demo family'),
  3::bigint, 'and the 3 seed events');

-- Demo accounts cannot delete themselves.
select tests.login_as('demodad');
select throws_ok($$ select public.delete_my_account('password1') $$, 'P0001', 'forbidden:demo',
  'delete_my_account for a demo user raises forbidden:demo');

select * from finish();
rollback;
