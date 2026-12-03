begin;
select plan(17);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.create_user('stranger');
select tests.login_as('mum');
select public.create_family('Tan family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));

-- A chat message and two cards, inserted by the server (service_role).
select tests.login_as('mum');
insert into public.chat_messages (family_id, body) values (public.my_family_id(), 'Dinner at Grandma''s on Saturday');
select tests.logout();
create temp table ids on commit drop as
  select f.id as fam, (select id from public.chat_messages where family_id = f.id and kind = 'message' limit 1) as msg
  from public.families f where f.name = 'Tan family' and f.created_by = tests.uid('mum');
grant select on ids to authenticated, service_role;
set local role service_role;
insert into public.ai_suggestions (family_id, source_message_id, kind, title, details, dedupe_key)
select fam, msg, 'event', 'Dinner at Grandma''s', '{"date":"2026-12-05","time":"19:00"}', 'event|dinner at grandma''s|2026-12-05' from ids;
insert into public.ai_suggestions (family_id, source_message_id, kind, title, details, dedupe_key)
select fam, msg, 'reminder', 'Buy cake', '{"date":"2026-12-05","time":null}', 'reminder|buy cake|2026-12-05' from ids;
select throws_ok(
  $$ insert into public.ai_suggestions (family_id, source_message_id, kind, title, details, dedupe_key)
     select fam, msg, 'event', 'Dinner at grandma''s', '{}', 'event|dinner at grandma''s|2026-12-05' from ids $$,
  '23505', null, 'the same kind, title and date is never suggested twice (FR-073)');
reset role;
create temp table cards on commit drop as
  select id, kind from public.ai_suggestions where family_id = (select fam from ids);
grant select on cards to authenticated;

-- Members read cards; strangers do not.
select tests.login_as('stranger');
select is((select count(*) from public.ai_suggestions), 0::bigint, 'a stranger reads no cards');
select tests.login_as('dad');
select is((select count(*) from public.ai_suggestions), 2::bigint, 'a member reads the family cards');

-- Accept for an event returns a preview and saves nothing.
select tests.login_as('mum');
select is(
  (public.accept_suggestion((select id from cards where kind = 'event'), 'event'))->'preview'->>'title',
  'Dinner at Grandma''s', 'accept for an event returns a preview');
select is((select status from public.ai_suggestions where id = (select id from cards where kind = 'event')),
  'open', 'a preview leaves the card open');

-- Reminder: the form is filled in for the member who tapped.
select is(
  (public.accept_suggestion((select id from cards where kind = 'reminder'), 'reminder'))->'form'->>'for_user_id',
  tests.uid('mum')::text, 'accept for a reminder fills the form for the member who tapped');

-- The first action wins (FR-072).
select lives_ok(
  format($$ select public.create_event('{"title":"Dinner at Grandma''s","all_day":true,"start_date":"2026-12-05"}'::jsonb, '{}', %L) $$,
    (select id from cards where kind = 'event')),
  'adding the event from a card works');
select is((select source from public.events where title = 'Dinner at Grandma''s'), 'ai_suggestion',
  'the event is marked as coming from a suggestion');
select is((select status || ':' || (acted_by = tests.uid('mum'))::text from public.ai_suggestions
            where id = (select id from cards where kind = 'event')),
  'accepted:true', 'the card is accepted by the member who added it');
select tests.login_as('dad');
select throws_ok(
  format($$ select public.create_event('{"title":"Dinner again","all_day":true,"start_date":"2026-12-05"}'::jsonb, '{}', %L) $$,
    (select id from cards where kind = 'event')),
  'P0001', 'conflict:already_acted', 'create_event twice with one suggestion conflicts');
select throws_ok(
  format($$ select public.dismiss_suggestion(%L) $$, (select id from cards where kind = 'event')),
  'P0001', 'conflict:already_acted', 'dismissing an accepted card conflicts');

-- FR-075: messages written while AI was off are never sent later. Switching on
-- records the moment; chat-suggest only sends messages written after it.
select tests.login_as('mum');
update public.families set ai_suggestions_enabled = false where id = public.my_family_id();
select throws_ok($$ update public.families set ai_enabled_since = '2000-01-01' where id = public.my_family_id() $$,
  '42501', null, 'members cannot move the switch-on time');
update public.families set ai_suggestions_enabled = true where id = public.my_family_id();
select ok((select ai_enabled_since >= now() from public.families where id = public.my_family_id()),
  'switching AI on records when it was switched on');

-- ai_usage counts by the member's local day, not UTC.
select tests.logout();
insert into public.ai_usage (family_id, user_id, kind, created_at)
select fam, tests.uid('mum'), 'quick_add', '2026-12-04T23:30:00Z' from ids;
select is(public.ai_usage_on((select fam from ids), tests.uid('mum'), 'quick_add', 'Asia/Kuala_Lumpur', '2026-12-05'),
  1, 'ai_usage counts by profile time zone');
select is(public.ai_usage_on((select fam from ids), tests.uid('mum'), 'quick_add', 'Asia/Kuala_Lumpur', '2026-12-04'),
  0, 'the UTC day does not count');

-- chat-suggest waits ~5 s (FR-066) before answering, so pg_net's default 5 s timeout
-- cut every call short on the hosted project. The trigger allows 30 s.
select ok((select prosrc ilike '%timeout_milliseconds := 30000%' from pg_proc
            where oid = 'public.tg_chat_after_insert_ai'::regproc),
  'the chat trigger gives chat-suggest 30 seconds');

-- DEC-26: an event saved straight from a card gets the event form's default category.
reset role;
update public.profiles set ai_events_without_asking = true where id = tests.uid('mum');
set local role service_role;
insert into public.ai_suggestions (family_id, source_message_id, kind, title, details, dedupe_key)
select fam, msg, 'event', 'Picnic', '{"date":"2026-12-06","time":null}', 'event|picnic|2026-12-06' from ids;
reset role;
select tests.login_as('mum');
select is(
  (public.accept_suggestion((select id from public.ai_suggestions where title = 'Picnic' and family_id = (select fam from ids)), 'event'))
    ->'event'->>'category',
  'family', 'an AI event looks like one added by hand (Family by default)');

select * from finish();
rollback;
