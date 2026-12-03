-- DEC-29: Find my device. A member switches it on for a phone or computer that has
-- notifications on. Family members can then ask that device to ring: it gets a push at
-- once (find-device Edge Function); with the app open it rings loudly and sends back
-- where it is. While switched on, the device also keeps a "last seen" place, saved when
-- the app is open there and location is already allowed. Switching off clears it.

alter table public.push_subscriptions
  add column findable boolean not null default false,
  add column last_lat double precision check (last_lat between -90 and 90),
  add column last_lng double precision check (last_lng between -180 and 180),
  add column last_accuracy_m double precision check (last_accuracy_m >= 0),
  add column last_seen_at timestamptz;

-- Re-registering the same browser keeps its Find my device choice, unless it is now
-- someone else's (a different member logged in on it).
create or replace function public.register_push(p_endpoint text, p_p256dh text, p_auth text, p_label text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform public.app_error('unauthenticated'); end if;
  if coalesce(p_endpoint, '') !~ '^https://' or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    perform public.app_error('validation_error', 'subscription');
  end if;
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id <> auth.uid();
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, label)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(coalesce(p_label, ''), 60))
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth, label = excluded.label;
end $$;

create table public.device_finds (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  device_id uuid not null references public.push_subscriptions (id) on delete cascade,
  owner_id uuid not null,
  requested_by uuid,
  created_at timestamptz not null default now(),
  rang_at timestamptz,
  answered_at timestamptz,
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  accuracy_m double precision,
  stopped_at timestamptz,
  foreign key (family_id, requested_by) references public.family_members (family_id, user_id) on delete set null (requested_by)
);
create index device_finds_device_idx on public.device_finds (device_id, created_at desc);
create index device_finds_family_idx on public.device_finds (family_id, created_at desc);
create trigger device_finds_signal after insert or update or delete on public.device_finds
  for each row execute function public.tg_signal_family();

alter table public.device_finds enable row level security;
revoke all on public.device_finds from anon, authenticated;
create policy device_finds_select_family on public.device_finds for select to authenticated
  using (family_id = public.my_family_id());
grant select on public.device_finds to authenticated;
grant all on public.device_finds to service_role;

/** Switch Find my device on or off for one of my devices. Off clears its last seen place. */
create or replace function public.set_device_findable(p_endpoint text, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.push_subscriptions
     set findable = coalesce(p_on, false),
         last_lat = case when p_on then last_lat end, last_lng = case when p_on then last_lng end,
         last_accuracy_m = case when p_on then last_accuracy_m end, last_seen_at = case when p_on then last_seen_at end
   where endpoint = p_endpoint and user_id = auth.uid();
  if not found then perform public.app_error('not_found'); end if;
end $$;

/**
 * My device says where it is: its last seen place, and the answer to any find request
 * from the last 15 minutes. Only while Find my device is on for it.
 */
create or replace function public.report_device_location(
  p_endpoint text, p_lat double precision, p_lng double precision, p_accuracy double precision)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  update public.push_subscriptions
     set last_lat = p_lat, last_lng = p_lng, last_accuracy_m = greatest(coalesce(p_accuracy, 0), 0), last_seen_at = now()
   where endpoint = p_endpoint and user_id = auth.uid() and findable
  returning id into v_id;
  if v_id is null then return; end if;
  update public.device_finds
     set answered_at = now(), lat = p_lat, lng = p_lng, accuracy_m = greatest(coalesce(p_accuracy, 0), 0)
   where device_id = v_id and answered_at is null and created_at > now() - interval '15 minutes';
end $$;

/** The device is ringing (or the member stopped it), for the family member who asked. */
create or replace function public.mark_device_find(p_endpoint text, p_stopped boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.device_finds f
     set rang_at = coalesce(f.rang_at, now()),
         stopped_at = case when p_stopped then now() else f.stopped_at end
    from public.push_subscriptions s
   where s.id = f.device_id and s.endpoint = p_endpoint and s.user_id = auth.uid()
     and f.created_at > now() - interval '15 minutes' and f.stopped_at is null;
end $$;

/** Devices in my family that can be found, with their last seen place; never their push keys. */
create or replace function public.family_findable_devices()
returns table (id uuid, user_id uuid, label text, last_lat double precision, last_lng double precision,
               last_accuracy_m double precision, last_seen_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.id, s.user_id, s.label, s.last_lat, s.last_lng, s.last_accuracy_m, s.last_seen_at
    from public.push_subscriptions s
    join public.family_members m on m.user_id = s.user_id
   where m.family_id = public.my_family_id() and s.findable
   order by s.user_id, s.created_at
$$;

revoke execute on function public.set_device_findable(text, boolean) from public, anon;
revoke execute on function public.report_device_location(text, double precision, double precision, double precision) from public, anon;
revoke execute on function public.mark_device_find(text, boolean) from public, anon;
revoke execute on function public.family_findable_devices() from public, anon;
grant execute on function public.set_device_findable(text, boolean) to authenticated;
grant execute on function public.report_device_location(text, double precision, double precision, double precision) to authenticated;
grant execute on function public.mark_device_find(text, boolean) to authenticated;
grant execute on function public.family_findable_devices() to authenticated;
