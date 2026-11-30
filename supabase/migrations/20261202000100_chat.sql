-- Home chat: messages, pins, read markers, system lines (spec D.3, G.2).

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  author_id uuid,
  kind text not null default 'message' check (kind in ('message', 'system')),
  body text,
  pinned boolean not null default false,
  pinned_at timestamptz,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  -- A leaving member's messages stay, attributed to Former member (C.4 rule 2).
  foreign key (family_id, author_id) references public.family_members (family_id, user_id)
    on delete set null (author_id),
  constraint chat_messages_body check (
    (deleted_at is not null and body is null)
    or (deleted_at is null and kind = 'system' and body is not null)
    or (deleted_at is null and kind = 'message' and char_length(body) between 1 and 1000)),
  constraint chat_messages_pin check (not pinned or (deleted_at is null and pinned_at is not null))
);
create index chat_messages_family_created_idx on public.chat_messages (family_id, created_at desc);
create index chat_messages_pinned_idx on public.chat_messages (family_id) where pinned;
create index chat_messages_author_idx on public.chat_messages (author_id, created_at);

create table public.chat_reads (
  family_id uuid not null,
  user_id uuid not null,
  last_read_at timestamptz not null default now(),
  primary key (family_id, user_id),
  foreign key (family_id, user_id) references public.family_members (family_id, user_id) on delete cascade
);

-- Messages: the author is the caller, the text is trimmed, at most 30 a minute (FR-032).
create or replace function public.tg_chat_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'message' then
    new.author_id := auth.uid();
    new.body := regexp_replace(coalesce(new.body, ''), '^\s+|\s+$', '', 'g');
    new.pinned := false;
    new.pinned_at := null;
    new.deleted_at := null;
    if (select count(*) from public.chat_messages m
         where m.author_id = new.author_id and m.kind = 'message'
           and m.created_at > now() - interval '1 minute') >= 30 then
      perform public.app_error('rate_limited');
    end if;
  end if;
  return new;
end $$;

create trigger chat_messages_before_insert before insert on public.chat_messages
  for each row execute function public.tg_chat_before_insert();
create trigger chat_messages_signal after insert or update or delete on public.chat_messages
  for each row execute function public.tg_signal_family();
create trigger chat_reads_signal after insert or update on public.chat_reads
  for each row execute function public.tg_signal_user();

-- Replaces the Task 3 stub.
create or replace function public.post_system_line(p_family uuid, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.chat_messages (family_id, kind, body) values (p_family, 'system', left(p_body, 1000));
end $$;

create or replace function public.delete_message(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.chat_messages;
begin
  select * into v from public.chat_messages where id = p_id and family_id = public.my_family_id();
  if not found then perform public.app_error('not_found'); end if;
  if v.kind <> 'message' or v.author_id is distinct from auth.uid() then
    perform public.app_error('forbidden');
  end if;
  if v.deleted_at is not null then return; end if;
  update public.chat_messages
     set body = null, deleted_at = now(), pinned = false, pinned_at = null
   where id = p_id;
end $$;

create or replace function public.set_pin(p_id uuid, p_pinned boolean, p_unpin_id uuid default null)
returns public.chat_messages language plpgsql security definer set search_path = '' as $$
declare
  v_family uuid := public.my_family_id();
  v_name text := public.display_name_of(auth.uid());
  v public.chat_messages;
begin
  if v_family is null then perform public.app_error('forbidden', 'not_member'); end if;
  -- Serialise pin changes per family so the limit of 3 holds under concurrency.
  perform 1 from public.families where id = v_family for update;

  select * into v from public.chat_messages where id = p_id and family_id = v_family;
  if not found then perform public.app_error('not_found'); end if;
  if v.deleted_at is not null then perform public.app_error('conflict', 'deleted'); end if;
  if v.kind <> 'message' then perform public.app_error('validation_error'); end if;

  if p_pinned then
    if v.pinned then return v; end if;
    if p_unpin_id is not null then
      update public.chat_messages set pinned = false, pinned_at = null
       where id = p_unpin_id and family_id = v_family and pinned;
      if found then perform public.post_system_line(v_family, v_name || ' unpinned a message'); end if;
    end if;
    if (select count(*) from public.chat_messages where family_id = v_family and pinned) >= 3 then
      perform public.app_error('conflict', 'pin_limit');
    end if;
    update public.chat_messages set pinned = true, pinned_at = now() where id = p_id returning * into v;
    perform public.post_system_line(v_family, v_name || ' pinned a message');
  else
    if not v.pinned then return v; end if;
    update public.chat_messages set pinned = false, pinned_at = null where id = p_id returning * into v;
    perform public.post_system_line(v_family, v_name || ' unpinned a message');
  end if;
  return v;
end $$;

create or replace function public.mark_chat_read(p_up_to timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_family uuid := public.my_family_id();
begin
  if v_family is null then return; end if;
  insert into public.chat_reads (family_id, user_id, last_read_at)
  values (v_family, auth.uid(), least(coalesce(p_up_to, now()), now()))
  on conflict (family_id, user_id)
  do update set last_read_at = greatest(public.chat_reads.last_read_at, excluded.last_read_at);
end $$;

create or replace function public.chat_unread_count()
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int
    from public.chat_messages m
   where m.family_id = public.my_family_id()
     and m.kind = 'message'
     and m.deleted_at is null
     and m.author_id is distinct from auth.uid()
     and m.created_at > coalesce(
           (select r.last_read_at from public.chat_reads r
             where r.family_id = m.family_id and r.user_id = auth.uid()),
           '-infinity'::timestamptz)
$$;

-- Family changes post system lines and audit entries (FR-012, FR-030, K.9).
create or replace function public.tg_families_after_update()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_name text := public.display_name_of(auth.uid());
begin
  if new.name is distinct from old.name then
    perform public.post_system_line(new.id, v_name || ' renamed the family to ' || new.name);
    perform public.audit(new.id, 'family_renamed', 'family', new.id, jsonb_build_object('name', new.name));
  end if;
  if new.avatar_kind is distinct from old.avatar_kind or new.avatar_value is distinct from old.avatar_value then
    perform public.post_system_line(new.id, v_name || ' changed the family picture');
    perform public.audit(new.id, 'family_avatar_changed', 'family', new.id);
  end if;
  if new.ai_suggestions_enabled is distinct from old.ai_suggestions_enabled then
    perform public.post_system_line(new.id, v_name || ' switched AI suggestions '
      || case when new.ai_suggestions_enabled then 'on' else 'off' end);
    perform public.audit(new.id, 'ai_suggestions_switched', 'family', new.id,
      jsonb_build_object('enabled', new.ai_suggestions_enabled));
  end if;
  return null;
end $$;

create trigger families_after_update after update on public.families
  for each row execute function public.tg_families_after_update();

-- Row-level security
alter table public.chat_messages enable row level security;
alter table public.chat_reads enable row level security;
revoke all on public.chat_messages, public.chat_reads from anon, authenticated;

create policy chat_messages_select_member on public.chat_messages for select to authenticated
  using (family_id = public.my_family_id());
create policy chat_messages_insert_member on public.chat_messages for insert to authenticated
  with check (family_id = public.my_family_id() and kind = 'message');
grant select on public.chat_messages to authenticated;
grant insert (family_id, body) on public.chat_messages to authenticated;

create policy chat_reads_select_own on public.chat_reads for select to authenticated
  using (user_id = auth.uid());
grant select on public.chat_reads to authenticated;

revoke execute on function public.post_system_line(uuid, text) from public, anon, authenticated;
revoke execute on function public.delete_message(uuid) from public, anon;
revoke execute on function public.set_pin(uuid, boolean, uuid) from public, anon;
revoke execute on function public.mark_chat_read(timestamptz) from public, anon;
revoke execute on function public.chat_unread_count() from public, anon;
grant execute on function public.delete_message(uuid) to authenticated;
grant execute on function public.set_pin(uuid, boolean, uuid) to authenticated;
grant execute on function public.mark_chat_read(timestamptz) to authenticated;
grant execute on function public.chat_unread_count() to authenticated;
