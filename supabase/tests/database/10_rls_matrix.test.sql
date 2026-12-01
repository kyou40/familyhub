-- NFR-09: a member of another family (the stranger) reads nothing of this family and
-- cannot insert, update or delete any of it: each write raises insufficient_privilege
-- or affects 0 rows.
begin;

-- Runs a statement as the current role: true when it is refused (42501) or touches no row.
create or replace function tests.denied(q text) returns boolean
language plpgsql as $$
declare n int;
begin
  execute q;
  get diagnostics n = row_count;
  return n = 0;
exception when insufficient_privilege then
  return true;
end $$;
grant execute on function tests.denied(text) to authenticated;

select tests.create_user('mum');
select tests.create_user('dad');
select tests.create_user('stranger');
select tests.create_user('other');
select tests.login_as('mum');
select public.create_family('Tan family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));
select tests.login_as('stranger');
select public.create_family('Lee family', 'color', 'rose');

-- One row of everything in the Tan family.
select tests.login_as('mum');
insert into public.chat_messages (family_id, body) values (public.my_family_id(), 'Private family chat');
select public.mark_chat_read(now());
select public.create_event('{"title":"Dinner","all_day":true,"start_date":"2026-12-05"}'::jsonb, array[tests.uid('dad')]);
select public.create_reminder('{"title":"Pill","category":"medication","starts_at":"2026-12-05T01:00:00Z","visibility":"everyone"}'::jsonb);
select public.start_location_share(array[tests.uid('dad')], '1h', 3.1, 101.6, 20);
select public.register_push('https://push.example/mum', 'k', 'a', 'Phone');
select tests.logout();
insert into public.reminder_logs (reminder_id, scheduled_for) select r.id, now() from public.reminders r join public.family_members m on m.family_id = r.family_id where m.user_id = tests.uid('mum') and r.title = 'Pill';
insert into public.ai_suggestions (family_id, source_message_id, kind, title, dedupe_key)
  select c.family_id, c.id, 'event', 'Dinner', 'event|dinner|2026-12-05' from public.chat_messages c
    join public.family_members m on m.family_id = c.family_id where m.user_id = tests.uid('mum') and c.body = 'Private family chat';
insert into public.notifications (user_id, type, title, dedupe_key) values (tests.uid('mum'), 'reminder_due', 'Pill', 'due:x');
insert into public.ai_usage (family_id, user_id, kind) select family_id, tests.uid('mum'), 'quick_add' from public.family_members where user_id = tests.uid('mum');

create temp table ids on commit drop as
  select f.id as fam,
         (select id from public.chat_messages where family_id = f.id and body = 'Private family chat') as msg,
         (select id from public.events where family_id = f.id and title = 'Dinner') as ev,
         (select id from public.reminders where family_id = f.id and title = 'Pill') as rem,
         (select l.id from public.reminder_logs l join public.reminders r on r.id = l.reminder_id where r.family_id = f.id limit 1) as log,
         (select id from public.ai_suggestions where family_id = f.id limit 1) as card,
         (select id from public.notifications where user_id = tests.uid('mum') and dedupe_key = 'due:x') as note
    from public.families f where f.created_by = tests.uid('mum');
grant select on ids to authenticated;

-- Every statement the stranger tries.
create temp table writes (name text, q text) on commit drop;
grant select on writes to authenticated;
insert into writes
select name, q from ids, lateral (values
  ('families update', format('update public.families set name = %L where id = %L', 'Hacked', fam)),
  ('families delete', format('delete from public.families where id = %L', fam)),
  ('family_members insert', format('insert into public.family_members (family_id, user_id) values (%L, auth.uid())', fam)),
  ('family_members delete', format('delete from public.family_members where family_id = %L', fam)),
  ('invites insert', format('insert into public.invites (family_id, code) values (%L, %L)', fam, 'ABCDEFGH')),
  ('invites delete', format('delete from public.invites where family_id = %L', fam)),
  ('chat_messages insert', format('insert into public.chat_messages (family_id, body) values (%L, %L)', fam, 'Intruder')),
  ('chat_messages update', format('update public.chat_messages set body = %L where id = %L', 'x', msg)),
  ('chat_messages delete', format('delete from public.chat_messages where id = %L', msg)),
  ('chat_reads delete', format('delete from public.chat_reads where family_id = %L', fam)),
  ('events update', format('update public.events set title = %L where id = %L', 'x', ev)),
  ('events delete', format('delete from public.events where id = %L', ev)),
  ('event_participants delete', format('delete from public.event_participants where event_id = %L', ev)),
  ('reminders update', format('update public.reminders set title = %L where id = %L', 'x', rem)),
  ('reminders delete', format('delete from public.reminders where id = %L', rem)),
  ('reminder_logs update', format('update public.reminder_logs set status = %L where id = %L', 'done', log)),
  ('ai_suggestions update', format('update public.ai_suggestions set status = %L where id = %L', 'dismissed', card)),
  ('ai_suggestions insert', format('insert into public.ai_suggestions (family_id, source_message_id, kind, title, dedupe_key) values (%L, %L, %L, %L, %L)', fam, msg, 'event', 'x', 'x')),
  ('notifications update', format('update public.notifications set read_at = now() where id = %L', note)),
  ('notifications delete', format('delete from public.notifications where id = %L', note)),
  ('push_subscriptions delete', 'delete from public.push_subscriptions where endpoint = ''https://push.example/mum'''),
  ('location_shares update', format('update public.location_shares set lat = 0 where family_id = %L', fam)),
  ('location_shares delete', format('delete from public.location_shares where family_id = %L', fam)),
  ('location_viewers insert', format('insert into public.location_viewers (family_id, owner_id, viewer_id) values (%L, %L, auth.uid())', fam, tests.uid('mum'))),
  ('ai_usage insert', format('insert into public.ai_usage (family_id, kind) values (%L, %L)', fam, 'quick_add')),
  ('audit_log insert', format('insert into public.audit_log (family_id, action, target_type) values (%L, %L, %L)', fam, 'x', 'x')),
  ('profiles update', format('update public.profiles set display_name = %L where id = %L', 'Hacked', tests.uid('mum')))
) as w(name, q);

select plan(21 + (select count(*)::int from writes));

select tests.login_as('stranger');
select is((select count(*) from public.families where id = (select fam from ids)), 0::bigint, 'families: stranger reads nothing');
select is((select count(*) from public.family_members where family_id = (select fam from ids)), 0::bigint, 'family_members');
select is((select count(*) from public.family_member_list where family_id = (select fam from ids)), 0::bigint, 'family_member_list');
select is((select count(*) from public.profiles where id in (tests.uid('mum'), tests.uid('dad'))), 0::bigint, 'profiles');
select is((select count(*) from public.invites where family_id = (select fam from ids)), 0::bigint, 'invites');
select is((select count(*) from public.chat_messages where family_id = (select fam from ids)), 0::bigint, 'chat_messages');
select is((select count(*) from public.chat_reads where family_id = (select fam from ids)), 0::bigint, 'chat_reads');
select is((select count(*) from public.events where family_id = (select fam from ids)), 0::bigint, 'events');
select is((select count(*) from public.event_participants where event_id = (select ev from ids)), 0::bigint, 'event_participants');
select is((select count(*) from public.ai_suggestions where family_id = (select fam from ids)), 0::bigint, 'ai_suggestions');
select is((select count(*) from public.reminders where family_id = (select fam from ids)), 0::bigint, 'reminders (even Everyone)');
select is((select count(*) from public.reminder_logs where id = (select log from ids)), 0::bigint, 'reminder_logs');
select is((select count(*) from public.notifications where user_id = tests.uid('mum')), 0::bigint, 'notifications');
select is((select count(*) from public.push_subscriptions where user_id = tests.uid('mum')), 0::bigint, 'push_subscriptions');
select is((select count(*) from public.location_shares where family_id = (select fam from ids)), 0::bigint, 'location_shares');
select is((select count(*) from public.location_viewers where family_id = (select fam from ids)), 0::bigint, 'location_viewers');
select throws_ok('select count(*) from public.audit_log', '42501', null, 'audit_log is not readable');
select throws_ok('select count(*) from public.ai_usage', '42501', null, 'ai_usage is not readable');
select throws_ok('select count(*) from public.delivery_log', '42501', null, 'delivery_log is not readable');
select throws_ok('select count(*) from public.invite_attempts', '42501', null, 'invite_attempts is not readable');
select ok((select count(*) = 0 from public.ai_suggestions s join public.chat_messages m on m.id = s.source_message_id
            where m.family_id = (select fam from ids)), 'joins cannot reach another family either');

select ok(tests.denied(q), name || ': refused or 0 rows') from writes order by name;

select * from finish();
rollback;
