-- Shared calendar: events and participants (spec D.5, G.2).

create table public.events (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 1000),
  place text not null default '' check (char_length(place) <= 120),
  all_day boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  start_date date,
  end_date date,
  category text not null default 'other'
    check (category in ('medical', 'family', 'work_school', 'birthday', 'other')),
  repeat text not null default 'none' check (repeat in ('none', 'weekly', 'monthly', 'yearly')),
  reminder_minutes int check (reminder_minutes in (15, 60, 1440)),
  everyone boolean not null default true,
  source text not null default 'manual' check (source in ('manual', 'ai_quick_add', 'ai_suggestion')),
  created_by uuid,
  time_zone text not null default 'Asia/Kuala_Lumpur' check (public.is_valid_tz(time_zone)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (family_id, created_by) references public.family_members (family_id, user_id)
    on delete set null (created_by),
  constraint events_when check (
    (all_day and start_date is not null and starts_at is null and ends_at is null
      and (end_date is null or end_date >= start_date))
    or (not all_day and starts_at is not null and start_date is null and end_date is null
      and (ends_at is null or ends_at > starts_at)))
);
create index events_family_idx on public.events (family_id);
create index events_family_starts_idx on public.events (family_id, starts_at);
create index events_family_start_date_idx on public.events (family_id, start_date);

create table public.event_participants (
  event_id uuid not null references public.events (id) on delete cascade,
  family_id uuid not null,
  user_id uuid not null,
  primary key (event_id, user_id),
  -- A participant who leaves the family drops out of the event (D.5 edge case).
  foreign key (family_id, user_id) references public.family_members (family_id, user_id) on delete cascade
);
create index event_participants_user_idx on public.event_participants (user_id);

create trigger events_signal after insert or update or delete on public.events
  for each row execute function public.tg_signal_family();
create trigger event_participants_signal after insert or update or delete on public.event_participants
  for each row execute function public.tg_signal_family();

-- Validates participant ids against the family; raises validation_error:participants.
create or replace function public.check_participants(p_family uuid, p_ids uuid[])
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select 1 from unnest(coalesce(p_ids, '{}')) u(id)
              where not exists (select 1 from public.family_members m
                                 where m.family_id = p_family and m.user_id = u.id)) then
    perform public.app_error('validation_error', 'participants');
  end if;
end $$;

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
  if v_source not in ('manual', 'ai_quick_add') then v_source := 'manual'; end if;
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
  return v;
end $$;

create or replace function public.update_event(
  p_id uuid, p_event jsonb, p_participant_ids uuid[], p_if_updated_at timestamptz)
returns public.events language plpgsql security definer set search_path = '' as $$
declare
  v_family uuid := public.my_family_id();
  v public.events;
begin
  select * into v from public.events where id = p_id and family_id = v_family for update;
  if not found then perform public.app_error('not_found'); end if;
  if v.created_by is distinct from auth.uid() then perform public.app_error('forbidden'); end if;
  if p_if_updated_at is not null and v.updated_at <> p_if_updated_at then
    perform public.app_error('conflict', 'stale');
  end if;
  perform public.check_participants(v_family, p_participant_ids);

  -- Edits apply to the whole series (FR-058).
  update public.events set
    title = btrim(p_event->>'title'),
    description = coalesce(p_event->>'description', ''),
    place = coalesce(p_event->>'place', ''),
    all_day = coalesce((p_event->>'all_day')::boolean, false),
    starts_at = (p_event->>'starts_at')::timestamptz,
    ends_at = (p_event->>'ends_at')::timestamptz,
    start_date = (p_event->>'start_date')::date,
    end_date = (p_event->>'end_date')::date,
    category = coalesce(p_event->>'category', 'other'),
    repeat = coalesce(p_event->>'repeat', 'none'),
    reminder_minutes = (p_event->>'reminder_minutes')::int,
    everyone = coalesce(cardinality(p_participant_ids), 0) = 0,
    updated_at = now()
  where id = p_id
  returning * into v;

  delete from public.event_participants where event_id = p_id;
  insert into public.event_participants (event_id, family_id, user_id)
  select distinct p_id, v_family, u.id from unnest(coalesce(p_participant_ids, '{}')) u(id);
  return v;
end $$;

alter table public.events enable row level security;
alter table public.event_participants enable row level security;
revoke all on public.events, public.event_participants from anon, authenticated;

create policy events_select_member on public.events for select to authenticated
  using (family_id = public.my_family_id());
create policy events_delete_creator on public.events for delete to authenticated
  using (family_id = public.my_family_id() and created_by = auth.uid());
grant select, delete on public.events to authenticated;

create policy event_participants_select_member on public.event_participants for select to authenticated
  using (family_id = public.my_family_id());
grant select on public.event_participants to authenticated;

revoke execute on function public.check_participants(uuid, uuid[]) from public, anon, authenticated;
revoke execute on function public.create_event(jsonb, uuid[], uuid) from public, anon;
revoke execute on function public.update_event(uuid, jsonb, uuid[], timestamptz) from public, anon;
grant execute on function public.create_event(jsonb, uuid[], uuid) to authenticated;
grant execute on function public.update_event(uuid, jsonb, uuid[], timestamptz) to authenticated;
