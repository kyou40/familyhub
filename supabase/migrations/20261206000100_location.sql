-- Opt-in, time-limited location sharing (spec D.7). Only the latest position is kept
-- (FR-081), only chosen viewers can read it (FR-084), and it is deleted on stop,
-- expiry (the Scheduler, every minute) or leaving the family (FR-083).

create table public.location_shares (
  user_id uuid primary key,
  family_id uuid not null,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  accuracy_m real not null check (accuracy_m >= 0),
  updated_at timestamptz not null default now(),
  expires_at timestamptz,
  started_at timestamptz not null default now(),
  foreign key (family_id, user_id) references public.family_members (family_id, user_id) on delete cascade
);
create index location_shares_family_idx on public.location_shares (family_id);
create index location_shares_expires_idx on public.location_shares (expires_at) where expires_at is not null;

create table public.location_viewers (
  family_id uuid not null,
  owner_id uuid not null,
  viewer_id uuid not null,
  primary key (owner_id, viewer_id),
  check (owner_id <> viewer_id),
  foreign key (family_id, owner_id) references public.family_members (family_id, user_id) on delete cascade,
  foreign key (family_id, viewer_id) references public.family_members (family_id, user_id) on delete cascade
);
create index location_viewers_viewer_idx on public.location_viewers (viewer_id);

alter table public.location_shares enable row level security;
alter table public.location_viewers enable row level security;
revoke all on public.location_shares, public.location_viewers from anon, authenticated;
grant select on public.location_shares, public.location_viewers to authenticated;
create policy location_shares_select on public.location_shares for select to authenticated
  using (user_id = auth.uid()
         or exists (select 1 from public.location_viewers v where v.owner_id = user_id and v.viewer_id = auth.uid()));
create policy location_viewers_select on public.location_viewers for select to authenticated
  using (owner_id = auth.uid() or viewer_id = auth.uid());

create trigger location_shares_signal after insert or update or delete on public.location_shares
  for each row execute function public.tg_signal_family();
create trigger location_viewers_signal after insert or update or delete on public.location_viewers
  for each row execute function public.tg_signal_family();

create or replace function public.set_location_viewers(p_viewer_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_family uuid := public.my_family_id();
begin
  if v_family is null then perform public.app_error('forbidden', 'not_member'); end if;
  perform public.check_participants(v_family, p_viewer_ids);
  delete from public.location_viewers where owner_id = v_uid;
  insert into public.location_viewers (family_id, owner_id, viewer_id)
  select distinct v_family, v_uid, u.id from unnest(coalesce(p_viewer_ids, '{}')) u(id) where u.id <> v_uid;
  -- No viewers left means nobody may see the position: stop sharing (FR-084).
  if not exists (select 1 from public.location_viewers where owner_id = v_uid) then
    delete from public.location_shares where user_id = v_uid;
  end if;
end $$;

create or replace function public.start_location_share(
  p_viewer_ids uuid[], p_duration text, p_lat double precision, p_lng double precision, p_accuracy real)
returns public.location_shares language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_family uuid := public.my_family_id();
  v_tz text;
  v_expires timestamptz;
  v public.location_shares;
begin
  if v_family is null then perform public.app_error('forbidden', 'not_member'); end if;
  if coalesce(cardinality(array_remove(p_viewer_ids, v_uid)), 0) = 0 then
    perform public.app_error('validation_error', 'viewers');
  end if;
  select coalesce(time_zone, 'Asia/Kuala_Lumpur') into v_tz from public.profiles where id = v_uid;
  v_expires := case p_duration
    when '1h' then now() + interval '1 hour'
    when '4h' then now() + interval '4 hours'
    -- The next local midnight in the sharer's time zone.
    when 'midnight' then ((now() at time zone v_tz)::date + 1)::timestamp at time zone v_tz
    when 'until_stopped' then null
  end;
  if p_duration not in ('1h', '4h', 'midnight', 'until_stopped') then
    perform public.app_error('validation_error', 'duration');
  end if;

  perform public.set_location_viewers(p_viewer_ids);
  insert into public.location_shares (user_id, family_id, lat, lng, accuracy_m, updated_at, expires_at, started_at)
  values (v_uid, v_family, p_lat, p_lng, p_accuracy, now(), v_expires, now())
  on conflict (user_id) do update set lat = excluded.lat, lng = excluded.lng, accuracy_m = excluded.accuracy_m,
    updated_at = now(), expires_at = excluded.expires_at
  returning * into v;

  perform public.audit(v_family, 'location_share_start', 'location_share', null,
    jsonb_build_object('viewers', (select count(*) from public.location_viewers where owner_id = v_uid),
                       'expires_at', v_expires));
  return v;
end $$;

-- FR-080: at most one position per minute, and nothing after expiry.
create or replace function public.update_location(p_lat double precision, p_lng double precision, p_accuracy real)
returns void language sql security definer set search_path = '' as $$
  update public.location_shares
     set lat = p_lat, lng = p_lng, accuracy_m = p_accuracy, updated_at = now()
   where user_id = auth.uid()
     and (expires_at is null or expires_at > now())
     and updated_at <= now() - interval '55 seconds'
$$;

create or replace function public.stop_location_share()
returns void language plpgsql security definer set search_path = '' as $$
declare v_family uuid := public.my_family_id();
begin
  delete from public.location_shares where user_id = auth.uid();
  delete from public.location_viewers where owner_id = auth.uid();
  if v_family is not null then
    perform public.audit(v_family, 'location_share_stop', 'location_share', null, '{}'::jsonb);
  end if;
end $$;

revoke execute on function public.set_location_viewers(uuid[]) from public, anon;
revoke execute on function public.start_location_share(uuid[], text, double precision, double precision, real) from public, anon;
revoke execute on function public.update_location(double precision, double precision, real) from public, anon;
revoke execute on function public.stop_location_share() from public, anon;
grant execute on function public.set_location_viewers(uuid[]) to authenticated;
grant execute on function public.start_location_share(uuid[], text, double precision, double precision, real) to authenticated;
grant execute on function public.update_location(double precision, double precision, real) to authenticated;
grant execute on function public.stop_location_share() to authenticated;
