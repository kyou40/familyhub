-- @mentions and AI location requests (DEC-22).
-- A message can mention family members; they are told even if chat alerts are off.
-- When a message asks where a mentioned member is, the AI posts a card asking that
-- member, in words, whether they want to share their location. Only they can answer.

alter table public.chat_messages add column mentions uuid[] not null default '{}';
grant insert (family_id, body, reply_to_id, voice_path, voice_ms, mentions) on public.chat_messages to authenticated;

create or replace function public.tg_chat_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'message' then
    new.author_id := auth.uid();
    new.pinned := false;
    new.pinned_at := null;
    new.deleted_at := null;
    if new.voice_path is not null then
      -- The recording must be the author's own upload in this family's folder.
      if split_part(new.voice_path, '/', 1) <> new.family_id::text
         or split_part(new.voice_path, '/', 2) <> new.author_id::text
         or not exists (select 1 from storage.objects o
                         where o.bucket_id = 'chat-voice' and o.name = new.voice_path) then
        perform public.app_error('validation_error', 'voice_not_found');
      end if;
      new.body := null;
    else
      new.voice_ms := null;
      new.body := regexp_replace(coalesce(new.body, ''), '^\s+|\s+$', '', 'g');
    end if;
    -- Mentions: only current members of this family, never the author, each once.
    new.mentions := coalesce((
      select array_agg(distinct m.user_id)
        from public.family_members m
       where m.family_id = new.family_id
         and m.user_id = any (coalesce(new.mentions, '{}'))
         and m.user_id is distinct from new.author_id), '{}');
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

-- Mentioned members get a chat_mention notification; others keep the chat_message rule.
-- Voice messages have no text, so the notification says so (fixes a not-null failure).
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('reminder_due', 'reminder_missed', 'chat_message', 'chat_mention', 'event_reminder'));

create or replace function public.tg_chat_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_text text;
begin
  if new.kind <> 'message' then return null; end if;
  v_text := left(coalesce(new.body, 'Voice message'), 100);
  insert into public.notifications (user_id, type, title, body, target_url, dedupe_key)
  select m.user_id, 'chat_mention', public.display_name_of(new.author_id) || ' mentioned you', v_text,
         '/?message=' || new.id, 'chat:' || new.id
    from public.family_members m
   where m.family_id = new.family_id
     and m.user_id = any (new.mentions)
  on conflict (user_id, dedupe_key) do nothing;
  insert into public.notifications (user_id, type, title, body, target_url, dedupe_key)
  select m.user_id, 'chat_message', public.display_name_of(new.author_id), v_text, '/',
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

-- Location requests are a third kind of AI card.
alter table public.ai_suggestions drop constraint if exists ai_suggestions_kind_check;
alter table public.ai_suggestions add constraint ai_suggestions_kind_check
  check (kind in ('event', 'reminder', 'location_request'));

-- Only the member who was asked can answer a location request, whatever path tries.
create or replace function public.tg_ai_suggestion_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.kind = 'location_request' and new.status is distinct from old.status
     and auth.uid() is not null
     and auth.uid() is distinct from nullif(old.details->>'person_id', '')::uuid then
    perform public.app_error('forbidden', 'not_asked');
  end if;
  return new;
end $$;
create trigger ai_suggestions_guard before update on public.ai_suggestions
  for each row execute function public.tg_ai_suggestion_guard();

/** The asked member answers: shared (after starting a share) or not now. */
create or replace function public.answer_location_request(p_id uuid, p_shared boolean)
returns public.ai_suggestions language plpgsql security definer set search_path = '' as $$
declare
  c public.ai_suggestions;
begin
  if public.my_family_id() is null then perform public.app_error('forbidden', 'not_member'); end if;
  c := public.lock_open_suggestion(p_id);
  if c.kind <> 'location_request' then perform public.app_error('validation_error', 'action'); end if;
  if nullif(c.details->>'person_id', '')::uuid is distinct from auth.uid() then
    perform public.app_error('forbidden', 'not_asked');
  end if;
  update public.ai_suggestions
     set status = case when p_shared then 'accepted' else 'dismissed' end,
         acted_by = auth.uid(), acted_at = now()
   where id = p_id
  returning * into c;
  return c;
end $$;

revoke execute on function public.answer_location_request(uuid, boolean) from public, anon;
grant execute on function public.answer_location_request(uuid, boolean) to authenticated;
revoke execute on function public.tg_ai_suggestion_guard() from public, anon, authenticated;
