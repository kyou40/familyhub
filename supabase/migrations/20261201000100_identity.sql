-- FamilyHub identity schema: profiles, families, members, invites, audit.
-- Spec G.2, G.3, G.4, K.7. Every person column that belongs to a family is a
-- composite foreign key to family_members, so leaving a family cascades or
-- nulls exactly as C.4 rule 2 says.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Helpers that do not depend on tables
-- ---------------------------------------------------------------------------

create or replace function public.is_valid_tz(tz text)
returns boolean language sql immutable set search_path = '' as $$
  select exists (select 1 from pg_catalog.pg_timezone_names where name = tz)
$$;

-- Raises the app's error format: message 'code' or 'code:reason' (spec I.1).
create or replace function public.app_error(p_code text, p_reason text default null)
returns void language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'P0001', message = p_code || coalesce(':' || p_reason, '');
end $$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 2 and 50),
  avatar_color text not null default 'sky'
    check (avatar_color in ('sky','teal','green','amber','orange','rose','violet','slate')),
  time_zone text not null default 'Asia/Kuala_Lumpur' check (public.is_valid_tz(time_zone)),
  language text not null default 'en' check (language in ('en')),
  text_size text not null default 'normal' check (text_size in ('normal','large','xlarge')),
  notification_prefs jsonb not null
    default '{"missed": true, "event": true, "chat": false, "chat_muted": false}'::jsonb
    check (jsonb_typeof(notification_prefs) = 'object'),
  quiet_hours jsonb check (
    quiet_hours is null or (
      quiet_hours->>'start' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      and quiet_hours->>'end' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      and quiet_hours->>'start' <> quiet_hours->>'end')),
  show_med_titles_in_push boolean not null default false,
  hide_ai_cards boolean not null default false,
  ai_events_without_asking boolean not null default false,
  phone text unique check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  consent_at timestamptz,
  med_notice_ack_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 60),
  avatar_kind text not null default 'color' check (avatar_kind in ('color','emoji')),
  avatar_value text not null default 'sky',
  created_by uuid references public.profiles (id) on delete set null,
  ai_suggestions_enabled boolean not null default true,
  ai_checked_until timestamptz,
  created_at timestamptz not null default now(),
  constraint families_avatar_color check (avatar_kind <> 'color' or avatar_value in
    ('sky','teal','green','amber','orange','rose','violet','slate','blue','lime','pink','stone')),
  constraint families_avatar_emoji check (avatar_kind <> 'emoji' or char_length(avatar_value) between 1 and 8)
);

create table public.family_members (
  family_id uuid not null references public.families (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (family_id, user_id),
  constraint family_members_one_family unique (user_id)
);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  code text not null unique check (code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$'),
  created_by uuid,
  expires_at timestamptz not null default now() + interval '7 days',
  used_by uuid references public.profiles (id) on delete set null,
  used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (family_id, created_by) references public.family_members (family_id, user_id)
    on delete set null (created_by)
);
create index invites_family_idx on public.invites (family_id);

create table public.invite_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index invite_attempts_user_idx on public.invite_attempts (user_id, created_at);

create table public.audit_log (
  id bigint generated always as identity primary key,
  family_id uuid references public.families (id) on delete set null,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  target_type text,
  target_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_created_idx on public.audit_log (created_at);

-- ---------------------------------------------------------------------------
-- Helpers that read tables (security definer: they must see past RLS)
-- ---------------------------------------------------------------------------

create or replace function public.my_family_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select family_id from public.family_members where user_id = auth.uid()
$$;

create or replace function public.is_verified()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select email_confirmed_at is not null and phone_confirmed_at is not null
    from auth.users where id = auth.uid()), false)
$$;

create or replace function public.display_name_of(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select display_name from public.profiles where id = p_user), 'Former member')
$$;

create or replace function public.audit(
  p_family uuid, p_action text, p_target_type text, p_target_id uuid, p_details jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log (family_id, actor_id, action, target_type, target_id, details)
  values (p_family, auth.uid(), p_action, p_target_type, p_target_id, coalesce(p_details, '{}'::jsonb))
$$;

-- Stub: Task 9 (chat migration) replaces this with a real insert.
create or replace function public.post_system_line(p_family uuid, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  null;
end $$;

-- Live update signals (spec H.5): content-free broadcasts; failures never block writes.
create or replace function public.signal_family(p_family uuid, p_table text, p_op text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_family is null then return; end if;
  perform realtime.send(jsonb_build_object('table', p_table, 'op', p_op), 'change',
                        'family:' || p_family::text, true);
exception when others then
  null;
end $$;

create or replace function public.signal_user(p_user uuid, p_table text, p_op text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null then return; end if;
  perform realtime.send(jsonb_build_object('table', p_table, 'op', p_op), 'change',
                        'user:' || p_user::text, true);
exception when others then
  null;
end $$;

-- Generic trigger: reads family_id (or id on families) from the row.
create or replace function public.tg_signal_family()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_row jsonb := to_jsonb(coalesce(new, old));
  v_family uuid;
begin
  v_family := coalesce((v_row->>'family_id')::uuid,
                       case when tg_table_name = 'families' then (v_row->>'id')::uuid end);
  perform public.signal_family(v_family, tg_table_name, tg_op);
  return null;
end $$;

create or replace function public.tg_signal_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_row jsonb := to_jsonb(coalesce(new, old));
begin
  perform public.signal_user(coalesce((v_row->>'user_id')::uuid, (v_row->>'id')::uuid), tg_table_name, tg_op);
  return null;
end $$;

create trigger families_signal after insert or update or delete on public.families
  for each row execute function public.tg_signal_family();
create trigger family_members_signal after insert or update or delete on public.family_members
  for each row execute function public.tg_signal_family();
create trigger profiles_signal after update on public.profiles
  for each row execute function public.tg_signal_user();

-- ---------------------------------------------------------------------------
-- Profile lifecycle
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_name text := btrim(coalesce(new.raw_user_meta_data->>'display_name', ''));
  v_phone text := nullif(coalesce(new.phone, new.raw_user_meta_data->>'phone', ''), '');
begin
  if char_length(v_name) < 2 then v_name := 'Member'; end if;
  if v_phone is not null and left(v_phone, 1) <> '+' then v_phone := '+' || v_phone; end if;
  insert into public.profiles (id, display_name, phone, consent_at, is_demo)
  values (new.id, left(v_name, 50), v_phone,
          case when (new.raw_user_meta_data->>'consent')::boolean then now() end,
          coalesce((new.raw_app_meta_data->>'is_demo')::boolean, false));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep profiles.phone in step with a confirmed phone change in Auth.
create or replace function public.handle_user_phone_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.phone is distinct from old.phone and coalesce(new.phone, '') <> '' then
    update public.profiles
       set phone = case when left(new.phone, 1) = '+' then new.phone else '+' || new.phone end
     where id = new.id;
  end if;
  return new;
end $$;

create trigger on_auth_user_phone_changed after update of phone on auth.users
  for each row execute function public.handle_user_phone_change();

-- When the last member leaves, the family and all its data go (C.4 rule 3, FR-019).
create or replace function public.tg_family_members_after_delete()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.families f
   where f.id = old.family_id
     and not exists (select 1 from public.family_members m where m.family_id = old.family_id);
  return null;
end $$;

create trigger family_members_last_member after delete on public.family_members
  for each row execute function public.tg_family_members_after_delete();

-- Members see name and avatar of each other, never phone or settings (G.4).
create view public.family_member_list as
  select m.family_id, m.user_id, p.display_name, p.avatar_color, m.joined_at
    from public.family_members m
    join public.profiles p on p.id = m.user_id
   where m.family_id = public.my_family_id();

-- ---------------------------------------------------------------------------
-- Row-level security and grants (default deny)
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.families enable row level security;
alter table public.family_members enable row level security;
alter table public.invites enable row level security;
alter table public.invite_attempts enable row level security;
alter table public.audit_log enable row level security;

revoke all on public.profiles, public.families, public.family_members, public.invites,
              public.invite_attempts, public.audit_log, public.family_member_list
  from anon, authenticated;

create policy profiles_select_own on public.profiles for select to authenticated
  using (id = auth.uid());
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
grant select on public.profiles to authenticated;
grant update (display_name, avatar_color, time_zone, language, text_size, notification_prefs,
              quiet_hours, show_med_titles_in_push, hide_ai_cards, ai_events_without_asking,
              med_notice_ack_at)
  on public.profiles to authenticated;

create policy families_select_member on public.families for select to authenticated
  using (id = public.my_family_id());
create policy families_update_member on public.families for update to authenticated
  using (id = public.my_family_id()) with check (id = public.my_family_id());
grant select on public.families to authenticated;
grant update (name, avatar_kind, avatar_value, ai_suggestions_enabled) on public.families to authenticated;

create policy family_members_select_same_family on public.family_members for select to authenticated
  using (family_id = public.my_family_id());
grant select on public.family_members to authenticated;

create policy invites_select_same_family on public.invites for select to authenticated
  using (family_id = public.my_family_id());
grant select on public.invites to authenticated;

grant select on public.family_member_list to authenticated;

revoke execute on function public.audit(uuid, text, text, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.post_system_line(uuid, text) from public, anon, authenticated;
revoke execute on function public.signal_family(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.signal_user(uuid, text, text) from public, anon, authenticated;

-- Realtime authorisation: members receive their family's and their own signals.
create policy fh_members_receive_signals on realtime.messages for select to authenticated
  using (
    realtime.topic() = 'family:' || public.my_family_id()::text
    or realtime.topic() = 'user:' || auth.uid()::text
  );
