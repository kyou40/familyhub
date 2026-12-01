-- AI suggestions and usage (spec D.5 quick-add, D.6 AI assistant, G.2).
-- The AI never writes here itself: Edge Functions validate its reply and insert
-- cards as service_role; members act on cards through the functions below (FR-077).

create extension if not exists pg_net with schema extensions;

create table public.ai_suggestions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  source_message_id uuid not null references public.chat_messages (id) on delete cascade,
  kind text not null check (kind in ('event', 'reminder')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  details jsonb not null default '{}'::jsonb,
  dedupe_key text not null,
  status text not null default 'open' check (status in ('open', 'accepted', 'dismissed')),
  acted_by uuid,
  acted_at timestamptz,
  created_at timestamptz not null default now(),
  -- FR-073: the same kind, normalised title and date is never suggested twice.
  unique (family_id, dedupe_key),
  foreign key (family_id, acted_by) references public.family_members (family_id, user_id)
    on delete set null (acted_by)
);
create index ai_suggestions_message_idx on public.ai_suggestions (source_message_id);
create index ai_suggestions_family_created_idx on public.ai_suggestions (family_id, created_at desc);

create table public.ai_usage (
  id bigint generated always as identity primary key,
  family_id uuid not null references public.families (id) on delete cascade,
  user_id uuid,
  kind text not null check (kind in ('quick_add', 'chat_check')),
  created_at timestamptz not null default now()
);
create index ai_usage_family_kind_created_idx on public.ai_usage (family_id, kind, created_at);

create trigger ai_suggestions_signal after insert or update or delete on public.ai_suggestions
  for each row execute function public.tg_signal_family();

alter table public.ai_suggestions enable row level security;
alter table public.ai_usage enable row level security;
revoke all on public.ai_suggestions, public.ai_usage from anon, authenticated;
grant select on public.ai_suggestions to authenticated;
create policy ai_suggestions_select_member on public.ai_suggestions for select to authenticated
  using (family_id = public.my_family_id());
-- ai_usage has no policies: only the server (service_role) reads and writes it.

-- Caps are counted per local day of the member (or family) time zone.
create or replace function public.ai_usage_on(
  p_family uuid, p_user uuid, p_kind text, p_tz text, p_local_date date)
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.ai_usage
   where family_id = p_family and kind = p_kind
     and (p_user is null or user_id = p_user)
     and (created_at at time zone p_tz)::date = p_local_date
$$;

create or replace function public.ai_usage_today(p_family uuid, p_user uuid, p_kind text, p_tz text)
returns int language sql stable security definer set search_path = '' as $$
  select public.ai_usage_on(p_family, p_user, p_kind, p_tz, (now() at time zone p_tz)::date)
$$;

-- Locks an open card in the caller's family, or raises.
create or replace function public.lock_open_suggestion(p_id uuid)
returns public.ai_suggestions language plpgsql security definer set search_path = '' as $$
declare v public.ai_suggestions;
begin
  select * into v from public.ai_suggestions
   where id = p_id and family_id = public.my_family_id() for update;
  if not found then perform public.app_error('not_found'); end if;
  if v.status <> 'open' then perform public.app_error('conflict', 'already_acted'); end if;
  return v;
end $$;

-- Replaces Day 3's create_event: with a suggestion id the card is locked, must be
-- open, and is marked accepted in the same transaction (the first action wins, FR-072).
create or replace function public.create_event(
  p_event jsonb, p_participant_ids uuid[], p_suggestion_id uuid default null)
returns public.events language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_family uuid := public.my_family_id();
  v_tz text;
  v public.events;
  v_source text := coalesce(p_event->>'source', 'manual');
begin
  if v_family is null then perform public.app_error('forbidden', 'not_member'); end if;
  if p_suggestion_id is not null then
    perform public.lock_open_suggestion(p_suggestion_id);
    v_source := 'ai_suggestion';
  elsif v_source not in ('manual', 'ai_quick_add') then
    v_source := 'manual';
  end if;
  perform public.check_participants(v_family, p_participant_ids);
  select time_zone into v_tz from public.profiles where id = v_uid;

  insert into public.events (family_id, title, description, place, all_day, starts_at, ends_at,
                             start_date, end_date, category, repeat, reminder_minutes, everyone,
                             source, created_by, time_zone)
  values (v_family, btrim(p_event->>'title'), coalesce(p_event->>'description', ''),
          coalesce(p_event->>'place', ''), coalesce((p_event->>'all_day')::boolean, false),
          (p_event->>'starts_at')::timestamptz, (p_event->>'ends_at')::timestamptz,
          (p_event->>'start_date')::date, (p_event->>'end_date')::date,
          coalesce(p_event->>'category', 'other'), coalesce(p_event->>'repeat', 'none'),
          (p_event->>'reminder_minutes')::int, coalesce(cardinality(p_participant_ids), 0) = 0,
          v_source, v_uid, coalesce(v_tz, 'Asia/Kuala_Lumpur'))
  returning * into v;

  insert into public.event_participants (event_id, family_id, user_id)
  select distinct v.id, v_family, u.id from unnest(coalesce(p_participant_ids, '{}')) u(id);

  if p_suggestion_id is not null then
    update public.ai_suggestions set status = 'accepted', acted_by = v_uid, acted_at = now()
     where id = p_suggestion_id;
  end if;
  return v;
end $$;

-- Add to calendar / Add reminder on a card (FR-071).
create or replace function public.accept_suggestion(p_id uuid, p_action text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  c public.ai_suggestions;
  v_auto boolean;
  v_tz text;
  v_date date;
  v_time time;
  v_person uuid;
  v_event public.events;
begin
  if public.my_family_id() is null then perform public.app_error('forbidden', 'not_member'); end if;
  c := public.lock_open_suggestion(p_id);
  if p_action is distinct from c.kind then perform public.app_error('validation_error', 'action'); end if;
  v_date := nullif(c.details->>'date', '')::date;
  v_time := nullif(c.details->>'time', '')::time;
  select coalesce(time_zone, 'Asia/Kuala_Lumpur'), ai_events_without_asking
    into v_tz, v_auto from public.profiles where id = v_uid;

  if c.kind = 'reminder' then
    -- Nothing is saved until the member taps Save in the reminder form.
    return jsonb_build_object('form', jsonb_build_object(
      'title', c.title, 'category', 'other', 'for_user_id', v_uid, 'suggestion_id', c.id,
      'starts_at', case when v_date is not null and v_time is not null
                        then to_jsonb(((v_date + v_time)::timestamp at time zone v_tz)) end));
  end if;

  if not coalesce(v_auto, false) or v_date is null then
    return jsonb_build_object('preview', c.details || jsonb_build_object('id', c.id, 'title', c.title));
  end if;

  -- FR-102: Add AI events without asking saves at once.
  select user_id into v_person from public.family_members
   where family_id = c.family_id and user_id = nullif(c.details->>'person_id', '')::uuid;
  v_event := public.create_event(
    case when v_time is null
      then jsonb_build_object('title', c.title, 'all_day', true, 'start_date', v_date)
      else jsonb_build_object('title', c.title, 'all_day', false,
                              'starts_at', ((v_date + v_time)::timestamp at time zone v_tz))
    end,
    case when v_person is null then '{}'::uuid[] else array[v_person] end,
    c.id);
  return jsonb_build_object('event', to_jsonb(v_event));
end $$;

create or replace function public.dismiss_suggestion(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.lock_open_suggestion(p_id);
  update public.ai_suggestions set status = 'dismissed', acted_by = auth.uid(), acted_at = now()
   where id = p_id;
end $$;

-- After each chat message, ask the chat-suggest function to consider a check (FR-065, FR-066).
-- It never blocks or fails the message: missing secrets or a pg_net error just skip the check.
create or replace function public.tg_chat_after_insert_ai()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_secret text;
begin
  if new.kind <> 'message' then return null; end if;
  if not exists (select 1 from public.families where id = new.family_id and ai_suggestions_enabled) then
    return null;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'cron_secret';
  if v_url is null or v_secret is null then return null; end if;
  perform net.http_post(
    url := v_url || '/functions/v1/chat-suggest',
    body := jsonb_build_object('message_id', new.id),
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-secret', v_secret));
  return null;
exception when others then
  raise warning 'chat-suggest trigger skipped: %', sqlerrm;
  return null;
end $$;

create trigger chat_messages_ai after insert on public.chat_messages
  for each row execute function public.tg_chat_after_insert_ai();

revoke execute on function public.ai_usage_on(uuid, uuid, text, text, date) from public, anon, authenticated;
revoke execute on function public.ai_usage_today(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.ai_usage_on(uuid, uuid, text, text, date) to service_role;
grant execute on function public.ai_usage_today(uuid, uuid, text, text) to service_role;
revoke execute on function public.lock_open_suggestion(uuid) from public, anon, authenticated;
revoke execute on function public.create_event(jsonb, uuid[], uuid) from public, anon;
revoke execute on function public.accept_suggestion(uuid, text) from public, anon;
revoke execute on function public.dismiss_suggestion(uuid) from public, anon;
grant execute on function public.create_event(jsonb, uuid[], uuid) to authenticated;
grant execute on function public.accept_suggestion(uuid, text) to authenticated;
grant execute on function public.dismiss_suggestion(uuid) to authenticated;
