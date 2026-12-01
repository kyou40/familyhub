-- Retention (G.5) and the v0 demo family (H.5, K.1, TS-23).

-- Every retention rule in one place; replaces Day 5's nightly_cleanup.
create or replace function public.run_retention()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r jsonb := '{}'::jsonb;
  n int;
begin
  delete from public.chat_messages where created_at < now() - interval '12 months';
  get diagnostics n = row_count; r := r || jsonb_build_object('chat_messages', n);
  delete from public.ai_suggestions where created_at < now() - interval '30 days';
  get diagnostics n = row_count; r := r || jsonb_build_object('ai_suggestions', n);
  delete from public.notifications where created_at < now() - interval '30 days';
  get diagnostics n = row_count; r := r || jsonb_build_object('notifications', n);
  delete from public.delivery_log where created_at < now() - interval '30 days';
  get diagnostics n = row_count; r := r || jsonb_build_object('delivery_log', n);
  delete from public.ai_usage where created_at < now() - interval '30 days';
  get diagnostics n = row_count; r := r || jsonb_build_object('ai_usage', n);
  delete from public.reminder_logs where scheduled_for < now() - interval '12 months';
  get diagnostics n = row_count; r := r || jsonb_build_object('reminder_logs', n);
  delete from public.audit_log where created_at < now() - interval '12 months';
  get diagnostics n = row_count; r := r || jsonb_build_object('audit_log', n);
  -- FR-048: done one-off reminders leave the Done section after 30 days.
  delete from public.reminders rm
   where rm.repeat_rule is null
     and (select l.status from public.reminder_logs l where l.reminder_id = rm.id
           order by l.scheduled_for desc limit 1) = 'done'
     and (select max(l.acted_at) from public.reminder_logs l where l.reminder_id = rm.id) < now() - interval '30 days';
  get diagnostics n = row_count; r := r || jsonb_build_object('reminders_done', n);
  delete from public.invites
   where coalesce(used_at, revoked_at, expires_at) < now() - interval '30 days';
  get diagnostics n = row_count; r := r || jsonb_build_object('invites', n);
  delete from public.invite_attempts where created_at < now() - interval '1 day';
  get diagnostics n = row_count; r := r || jsonb_build_object('invite_attempts', n);
  return r;
end $$;

-- The demo accounts' login details, written once per environment by
-- scripts/create-demo-users.ts. Not readable by clients.
create table public.demo_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null
);
alter table public.demo_accounts enable row level security;
revoke all on public.demo_accounts from anon, authenticated;

-- Acts as a member for the next statements, so triggers that use auth.uid() work.
create or replace function public.act_as(p_user uuid)
returns void language sql set search_path = '' as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), true)
$$;

-- Nightly: every family whose members are all demo accounts goes back to the seed.
create or replace function public.reset_demo_family()
returns void language plpgsql security definer set search_path = '' as $$
declare
  f record;
  v_mum uuid;
  v_dad uuid;
  v_kid uuid;
  v_tz text;
  v_today date;
  v_sunday date;
  v_saturday date;
  v_old_claims text := current_setting('request.jwt.claims', true);
begin
  for f in
    select m.family_id from public.family_members m join public.profiles p on p.id = m.user_id
     group by m.family_id having bool_and(p.is_demo) and count(*) >= 3
  loop
    -- Members by joining order: the creator is Mum, then Dad, then Kid.
    select (array_agg(user_id order by joined_at))[1], (array_agg(user_id order by joined_at))[2],
           (array_agg(user_id order by joined_at))[3]
      into v_mum, v_dad, v_kid from public.family_members where family_id = f.family_id;

    delete from public.chat_messages where family_id = f.family_id;
    delete from public.reminders where family_id = f.family_id;
    delete from public.events where family_id = f.family_id;
    delete from public.invites where family_id = f.family_id;
    delete from public.location_shares where family_id = f.family_id;
    delete from public.location_viewers where family_id = f.family_id;
    delete from public.chat_reads where family_id = f.family_id;
    delete from public.ai_usage where family_id = f.family_id;
    delete from public.audit_log where family_id = f.family_id;
    delete from public.notifications where user_id in (v_mum, v_dad, v_kid);
    delete from public.push_subscriptions where user_id in (v_mum, v_dad, v_kid);

    update public.families set name = 'Demo family', avatar_kind = 'emoji', avatar_value = '🏡',
           ai_suggestions_enabled = true where id = f.family_id;
    update public.profiles p set display_name = x.name, avatar_color = x.color, time_zone = 'Asia/Kuala_Lumpur',
           text_size = 'normal', hide_ai_cards = false, ai_events_without_asking = false
      from (values (v_mum, 'Mum', 'rose'), (v_dad, 'Dad', 'sky'), (v_kid, 'Kid', 'amber')) as x(id, name, color)
     where p.id = x.id;

    v_tz := 'Asia/Kuala_Lumpur';
    v_today := (now() at time zone v_tz)::date;
    v_sunday := v_today + ((7 - extract(dow from v_today)::int) % 7 + case when extract(dow from v_today) = 0 then 7 else 0 end);
    v_saturday := v_today + ((6 - extract(dow from v_today)::int + 7) % 7 + case when extract(dow from v_today) = 6 then 7 else 0 end);

    -- Six messages over the last two hours, each by its author.
    perform public.act_as(v_mum);
    insert into public.chat_messages (family_id, body, created_at) values (f.family_id, 'Good morning everyone!', now() - interval '120 minutes');
    perform public.act_as(v_dad);
    insert into public.chat_messages (family_id, body, created_at) values (f.family_id, 'There will be a dinner this Sunday', now() - interval '100 minutes');
    perform public.act_as(v_kid);
    insert into public.chat_messages (family_id, body, created_at) values (f.family_id, 'Can someone help me with my science project?', now() - interval '80 minutes');
    perform public.act_as(v_mum);
    insert into public.chat_messages (family_id, body, created_at) values (f.family_id, 'Grandma''s birthday is on the 20th, let''s plan something', now() - interval '60 minutes');
    perform public.act_as(v_dad);
    insert into public.chat_messages (family_id, body, created_at) values (f.family_id, 'Help to buy milk later', now() - interval '40 minutes');
    perform public.act_as(v_kid);
    insert into public.chat_messages (family_id, body, created_at) values (f.family_id, 'On my way home', now() - interval '20 minutes');
    perform set_config('request.jwt.claims', coalesce(v_old_claims, ''), true);
    perform set_config('request.jwt.claim.sub', '', true);
    update public.families set ai_checked_until = now() where id = f.family_id;

    -- Three reminders: Mum's daily medication for everyone, Buy milk for Kid, Dad's private dentist.
    insert into public.reminders (family_id, created_by, for_user_id, title, category, starts_at, time_zone,
                                  repeat_rule, visibility, alert_scope, alert_user_id)
    values
      (f.family_id, v_mum, v_mum, 'Blood pressure pill', 'medication', (v_today + time '08:00') at time zone v_tz, v_tz,
       '{"type":"daily"}', 'everyone', 'everyone', null),
      (f.family_id, v_mum, v_kid, 'Buy milk', 'other', (v_today + time '18:00') at time zone v_tz, v_tz,
       null, 'private', 'member', v_mum),
      (f.family_id, v_dad, v_dad, 'Dentist', 'appointment', (v_today + 3 + time '10:00') at time zone v_tz, v_tz,
       null, 'private', 'none', null);

    -- Three events: Sunday dinner, the school concert and weekly swimming.
    insert into public.events (family_id, title, all_day, start_date, category, everyone, created_by, time_zone)
    values (f.family_id, 'Family dinner', true, v_sunday, 'family', true, v_dad, v_tz);
    with e as (
      insert into public.events (family_id, title, all_day, starts_at, category, everyone, created_by, time_zone, reminder_minutes)
      values (f.family_id, 'School concert', false, (v_today + 5 + time '19:00') at time zone v_tz, 'work_school', false, v_mum, v_tz, 60)
      returning id)
    insert into public.event_participants (event_id, family_id, user_id) select e.id, f.family_id, v_kid from e;
    with e as (
      insert into public.events (family_id, title, all_day, starts_at, repeat, category, everyone, created_by, time_zone)
      values (f.family_id, 'Swimming class', false, (v_saturday + time '09:00') at time zone v_tz, 'weekly', 'other', false, v_mum, v_tz)
      returning id)
    insert into public.event_participants (event_id, family_id, user_id) select e.id, f.family_id, v_kid from e;
  end loop;
end $$;

-- Hourly: the demo logins work again, whatever a visitor changed (K.1).
create or replace function public.reset_demo_credentials()
returns void language plpgsql security definer set search_path = '' as $$
declare v_password text;
begin
  select decrypted_secret into v_password from vault.decrypted_secrets where name = 'demo_password';
  if v_password is null then return; end if;
  update auth.users u
     set encrypted_password = extensions.crypt(v_password, extensions.gen_salt('bf')),
         email = d.email,
         email_confirmed_at = coalesce(u.email_confirmed_at, now()),
         banned_until = null,
         updated_at = now()
    from public.demo_accounts d
   where d.user_id = u.id;
  delete from auth.sessions where user_id in (select user_id from public.demo_accounts);
end $$;

revoke execute on function public.run_retention() from public, anon, authenticated;
revoke execute on function public.act_as(uuid) from public, anon, authenticated;
revoke execute on function public.reset_demo_family() from public, anon, authenticated;
revoke execute on function public.reset_demo_credentials() from public, anon, authenticated;

select cron.unschedule('nightly-cleanup') where exists (select 1 from cron.job where jobname = 'nightly-cleanup');
drop function if exists public.nightly_cleanup();
-- 03:00, 03:05 Kuala Lumpur, and every hour.
select cron.schedule('retention', '0 19 * * *', 'select public.run_retention()');
select cron.schedule('demo-reset', '5 19 * * *', 'select public.reset_demo_family()');
select cron.schedule('demo-credentials', '0 * * * *', 'select public.reset_demo_credentials()');
