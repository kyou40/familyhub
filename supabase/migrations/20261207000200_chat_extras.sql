-- Chat extras (DEC-21): replies, seen ticks, emoji reactions, starred messages,
-- and a translate quota. Everything stays inside the family, enforced here.

-- Replies: a message can quote one earlier message from the same family.
alter table public.chat_messages
  add column reply_to_id uuid references public.chat_messages (id) on delete set null;

create or replace function public.tg_chat_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'message' then
    new.author_id := auth.uid();
    new.body := regexp_replace(coalesce(new.body, ''), '^\s+|\s+$', '', 'g');
    new.pinned := false;
    new.pinned_at := null;
    new.deleted_at := null;
    if new.reply_to_id is not null and not exists (
      select 1 from public.chat_messages r
       where r.id = new.reply_to_id and r.family_id = new.family_id and r.kind = 'message'
    ) then
      new.reply_to_id := null;
    end if;
    if (select count(*) from public.chat_messages m
         where m.author_id = new.author_id and m.kind = 'message'
           and m.created_at > now() - interval '1 minute') >= 30 then
      perform public.app_error('rate_limited');
    end if;
  end if;
  return new;
end $$;

grant insert (family_id, body, reply_to_id) on public.chat_messages to authenticated;

-- Seen ticks: members can see how far each member of their family has read.
-- Only the timestamp is shared, never what a member did with a message.
drop policy if exists chat_reads_select_own on public.chat_reads;
create policy chat_reads_select_family on public.chat_reads for select to authenticated
  using (family_id = public.my_family_id());
create trigger chat_reads_signal_family after insert or update on public.chat_reads
  for each row execute function public.tg_signal_family();

-- Reactions: one emoji per member per message, from a fixed set.
create table public.chat_reactions (
  message_id uuid not null references public.chat_messages (id) on delete cascade,
  family_id uuid not null,
  user_id uuid not null,
  emoji text not null check (emoji in ('👍', '❤️', '😂', '😮', '😢', '🙏')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id),
  foreign key (family_id, user_id) references public.family_members (family_id, user_id) on delete cascade
);
create index chat_reactions_family_idx on public.chat_reactions (family_id);
create trigger chat_reactions_signal after insert or update or delete on public.chat_reactions
  for each row execute function public.tg_signal_family();

-- Stars: a member's own bookmarks; nobody else sees them.
create table public.chat_stars (
  user_id uuid not null,
  message_id uuid not null references public.chat_messages (id) on delete cascade,
  family_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, message_id),
  foreign key (family_id, user_id) references public.family_members (family_id, user_id) on delete cascade
);
create trigger chat_stars_signal after insert or delete on public.chat_stars
  for each row execute function public.tg_signal_user();

/** Sets my reaction to a message; null removes it. Same emoji again also removes it. */
create or replace function public.set_reaction(p_message uuid, p_emoji text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_family uuid := public.my_family_id();
  v public.chat_messages;
  v_current text;
begin
  if v_family is null then perform public.app_error('forbidden', 'not_member'); end if;
  select * into v from public.chat_messages where id = p_message and family_id = v_family;
  if not found then perform public.app_error('not_found'); end if;
  if v.kind <> 'message' or v.deleted_at is not null then perform public.app_error('conflict', 'deleted'); end if;

  select emoji into v_current from public.chat_reactions where message_id = p_message and user_id = auth.uid();
  if p_emoji is null or p_emoji = v_current then
    delete from public.chat_reactions where message_id = p_message and user_id = auth.uid();
    return null;
  end if;
  if p_emoji not in ('👍', '❤️', '😂', '😮', '😢', '🙏') then perform public.app_error('validation_error'); end if;
  insert into public.chat_reactions (message_id, family_id, user_id, emoji)
  values (p_message, v_family, auth.uid(), p_emoji)
  on conflict (message_id, user_id) do update set emoji = excluded.emoji, created_at = now();
  return p_emoji;
end $$;

/** Stars or unstars a message for me; returns whether it is now starred. */
create or replace function public.toggle_star(p_message uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_family uuid := public.my_family_id();
begin
  if v_family is null then perform public.app_error('forbidden', 'not_member'); end if;
  if not exists (select 1 from public.chat_messages
                  where id = p_message and family_id = v_family and kind = 'message' and deleted_at is null) then
    perform public.app_error('not_found');
  end if;
  delete from public.chat_stars where user_id = auth.uid() and message_id = p_message;
  if found then return false; end if;
  insert into public.chat_stars (user_id, message_id, family_id) values (auth.uid(), p_message, v_family);
  return true;
end $$;

-- A deleted message loses its reactions and stars along with its text.
create or replace function public.tg_chat_after_delete_text()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    delete from public.chat_reactions where message_id = new.id;
    delete from public.chat_stars where message_id = new.id;
  end if;
  return null;
end $$;
create trigger chat_messages_after_delete_text after update of deleted_at on public.chat_messages
  for each row execute function public.tg_chat_after_delete_text();

-- Translate quota: counted like the other AI features.
alter table public.ai_usage drop constraint if exists ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check
  check (kind in ('quick_add', 'chat_check', 'translate'));

-- Row-level security
alter table public.chat_reactions enable row level security;
alter table public.chat_stars enable row level security;
revoke all on public.chat_reactions, public.chat_stars from anon, authenticated;
create policy chat_reactions_select_family on public.chat_reactions for select to authenticated
  using (family_id = public.my_family_id());
create policy chat_stars_select_own on public.chat_stars for select to authenticated
  using (user_id = auth.uid());
grant select on public.chat_reactions, public.chat_stars to authenticated;
grant all on public.chat_reactions, public.chat_stars to service_role;

revoke execute on function public.set_reaction(uuid, text) from public, anon;
revoke execute on function public.toggle_star(uuid) from public, anon;
grant execute on function public.set_reaction(uuid, text) to authenticated;
grant execute on function public.toggle_star(uuid) to authenticated;
revoke execute on function public.tg_chat_after_delete_text() from public, anon, authenticated;
