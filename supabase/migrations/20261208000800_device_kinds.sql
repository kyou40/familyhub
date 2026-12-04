-- DEC-32: one account can have several findable devices (up to the 5-device limit),
-- e.g. a phone and a laptop. Each keeps what kind it is (phone, tablet, computer) and a
-- name its owner can change; the name stays when the browser registers again.

alter table public.push_subscriptions
  add column kind text check (kind in ('phone', 'tablet', 'computer'));

drop function public.register_push(text, text, text, text);
create function public.register_push(p_endpoint text, p_p256dh text, p_auth text, p_label text, p_kind text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform public.app_error('unauthenticated'); end if;
  if coalesce(p_endpoint, '') !~ '^https://' or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    perform public.app_error('validation_error', 'subscription');
  end if;
  if p_kind is not null and p_kind not in ('phone', 'tablet', 'computer') then
    perform public.app_error('validation_error', 'kind');
  end if;
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id <> auth.uid();
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, label, kind)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(coalesce(p_label, ''), 60), p_kind)
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth,
        label = coalesce(nullif(public.push_subscriptions.label, ''), excluded.label),
        kind = coalesce(excluded.kind, public.push_subscriptions.kind);
end $$;
revoke execute on function public.register_push(text, text, text, text, text) from public, anon;
grant execute on function public.register_push(text, text, text, text, text) to authenticated;

/** Names one of my devices ("Work laptop"). */
create or replace function public.rename_my_device(p_id uuid, p_label text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_label text := btrim(coalesce(p_label, ''));
begin
  if v_label = '' or length(v_label) > 60 then perform public.app_error('validation_error', 'label'); end if;
  update public.push_subscriptions set label = v_label where id = p_id and user_id = auth.uid();
  if not found then perform public.app_error('not_found'); end if;
end $$;
revoke execute on function public.rename_my_device(uuid, text) from public, anon;
grant execute on function public.rename_my_device(uuid, text) to authenticated;

drop function public.family_findable_devices();
create function public.family_findable_devices()
returns table (id uuid, user_id uuid, label text, kind text, last_lat double precision, last_lng double precision,
               last_accuracy_m double precision, last_seen_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.id, s.user_id, s.label, s.kind, s.last_lat, s.last_lng, s.last_accuracy_m, s.last_seen_at
    from public.push_subscriptions s
    join public.family_members m on m.user_id = s.user_id
   where m.family_id = public.my_family_id() and s.findable
   order by s.user_id, s.created_at
$$;
revoke execute on function public.family_findable_devices() from public, anon;
grant execute on function public.family_findable_devices() to authenticated;
