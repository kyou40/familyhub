-- Notifications, push subscriptions and delivery attempts (spec D.8, G.2, L.2).
-- The Scheduler (send-reminders) creates reminder and event notifications and sends
-- pushes; chat notifications come from the trigger below.

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in ('reminder_due', 'reminder_missed', 'chat_message', 'event_reminder')),
  title text not null,
  body text not null default '',
  target_url text not null default '/',
  dedupe_key text not null,
  push_status text not null default 'pending' check (push_status in ('pending', 'sent', 'skipped', 'failed')),
  push_attempts int not null default 0,
  next_push_at timestamptz,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  -- A Scheduler that runs twice creates no duplicate.
  unique (user_id, dedupe_key)
);
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index notifications_push_idx on public.notifications (next_push_at) where push_status = 'pending';

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  label text not null default '' check (char_length(label) <= 60),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

create table public.delivery_log (
  id bigint generated always as identity primary key,
  notification_id uuid not null references public.notifications (id) on delete cascade,
  channel text not null default 'push' check (channel = 'push'),
  status text not null check (status in ('sent', 'failed', 'skipped')),
  attempt int not null default 1,
  error text,
  created_at timestamptz not null default now()
);
create index delivery_log_notification_idx on public.delivery_log (notification_id);

-- FR-091: at most 5 devices per member.
create or replace function public.tg_push_device_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.push_subscriptions where user_id = new.user_id) >= 5 then
    perform public.app_error('conflict', 'device_limit');
  end if;
  return new;
end $$;
create trigger push_subscriptions_limit before insert on public.push_subscriptions
  for each row execute function public.tg_push_device_limit();

alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.delivery_log enable row level security;
revoke all on public.notifications, public.push_subscriptions, public.delivery_log from anon, authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant select, delete on public.push_subscriptions to authenticated;
create policy notifications_select_own on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy notifications_update_own on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy push_subscriptions_select_own on public.push_subscriptions for select to authenticated
  using (user_id = auth.uid());
create policy push_subscriptions_delete_own on public.push_subscriptions for delete to authenticated
  using (user_id = auth.uid());
-- delivery_log has no policies: only the server reads and writes it.

create trigger notifications_signal after insert or update or delete on public.notifications
  for each row execute function public.tg_signal_user();

-- A browser re-subscribing replaces its old row, even if another account had it.
create or replace function public.register_push(p_endpoint text, p_p256dh text, p_auth text, p_label text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform public.app_error('unauthenticated'); end if;
  if coalesce(p_endpoint, '') !~ '^https://' or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    perform public.app_error('validation_error', 'subscription');
  end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, label)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(coalesce(p_label, ''), 60));
end $$;

create or replace function public.mark_all_read()
returns void language sql security definer set search_path = '' as $$
  update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null
$$;

-- New chat messages notify members who switched chat notifications on and have not
-- muted the chat (FR-093: off by default). Pinning sends nothing.
create or replace function public.tg_chat_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.kind <> 'message' then return null; end if;
  insert into public.notifications (user_id, type, title, body, target_url, dedupe_key)
  select m.user_id, 'chat_message', public.display_name_of(new.author_id), left(new.body, 100), '/',
         'chat:' || new.id
    from public.family_members m
    join public.profiles p on p.id = m.user_id
   where m.family_id = new.family_id
     and m.user_id is distinct from new.author_id
     and coalesce((p.notification_prefs->>'chat')::boolean, false)
     and not coalesce((p.notification_prefs->>'chat_muted')::boolean, false)
  on conflict (user_id, dedupe_key) do nothing;
  return null;
end $$;
create trigger chat_messages_notify after insert on public.chat_messages
  for each row execute function public.tg_chat_notify();

revoke execute on function public.register_push(text, text, text, text) from public, anon;
revoke execute on function public.mark_all_read() from public, anon;
grant execute on function public.register_push(text, text, text, text) to authenticated;
grant execute on function public.mark_all_read() to authenticated;
