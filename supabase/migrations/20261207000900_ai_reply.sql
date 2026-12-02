-- DEC-25: members can ask the assistant in the chat by writing @AI ("@AI what should we
-- cook tonight?", or a reply to a message with "@AI summarise this"). The answer is a chat
-- message from FamilyHub AI, posted by the ai-reply Edge Function (service role only).

alter table public.chat_messages add column ai boolean not null default false;
-- An assistant message has no member author and is always plain text.
alter table public.chat_messages add constraint chat_messages_ai check (
  not ai or (author_id is null and kind = 'message' and voice_path is null and photo_path is null and loc_lat is null));
-- Members cannot set it: the insert grant (20261207000700) lists the columns they may write.

alter table public.ai_usage drop constraint if exists ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check
  check (kind in ('quick_add', 'chat_check', 'translate', 'transcribe', 'reply'));

-- Insert rules as in 20261207000700, except that an assistant message keeps no author.
create or replace function public.tg_chat_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_own text;
begin
  if new.kind = 'message' then
    -- Assistant answers come from the service role and have no member author (DEC-25).
    new.author_id := case when new.ai then null else auth.uid() end;
    new.pinned := false;
    new.pinned_at := null;
    new.deleted_at := null;
    v_own := new.family_id::text || '/' || new.author_id::text || '/';
    if new.voice_path is not null then
      -- The recording must be the author's own upload in this family's folder.
      if left(new.voice_path, length(v_own)) <> v_own
         or not exists (select 1 from storage.objects o
                         where o.bucket_id = 'chat-voice' and o.name = new.voice_path) then
        perform public.app_error('validation_error', 'voice_not_found');
      end if;
      new.body := null;
      new.photo_path := null; new.photo_thumb_path := null; new.photo_w := null; new.photo_h := null;
      new.loc_lat := null; new.loc_lng := null; new.loc_label := null;
    elsif new.photo_path is not null then
      if left(new.photo_path, length(v_own)) <> v_own
         or left(coalesce(new.photo_thumb_path, ''), length(v_own)) <> v_own
         or not exists (select 1 from storage.objects o where o.bucket_id = 'chat-photo' and o.name = new.photo_path)
         or not exists (select 1 from storage.objects o where o.bucket_id = 'chat-photo' and o.name = new.photo_thumb_path) then
        perform public.app_error('validation_error', 'photo_not_uploaded');
      end if;
      new.body := nullif(regexp_replace(coalesce(new.body, ''), '^\s+|\s+$', '', 'g'), '');
      new.voice_ms := null;
      new.loc_lat := null; new.loc_lng := null; new.loc_label := null;
    elsif new.loc_lat is not null or new.loc_lng is not null then
      if new.loc_lat is null or new.loc_lng is null then perform public.app_error('validation_error', 'location'); end if;
      new.body := null;
      new.voice_ms := null;
      new.loc_label := nullif(left(regexp_replace(coalesce(new.loc_label, ''), '^\s+|\s+$', '', 'g'), 200), '');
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
    if not new.ai and (select count(*) from public.chat_messages m
         where m.author_id = new.author_id and m.kind = 'message'
           and m.created_at > now() - interval '1 minute') >= 30 then
      perform public.app_error('rate_limited');
    end if;
  end if;
  return new;
end $$;

-- "@AI" as a word: not part of an e-mail address or a longer name ("@Aisyah").
create or replace function public.asks_ai(p_body text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_body ~* '(^|[^[:alnum:]_@.])@ai($|[^[:alnum:]_])', false)
$$;

create or replace function public.tg_chat_after_insert_ai()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_secret text;
  v_on boolean;
  v_asks boolean;
begin
  -- The assistant's own messages never trigger the assistant.
  if new.kind <> 'message' or new.ai then return null; end if;
  v_on := exists (select 1 from public.families where id = new.family_id and ai_suggestions_enabled);
  v_asks := public.asks_ai(new.body);
  if not v_on and not v_asks then return null; end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'cron_secret';
  if v_url is null or v_secret is null then return null; end if;
  if v_on then
    perform net.http_post(
      url := v_url || case when new.voice_path is not null then '/functions/v1/transcribe' else '/functions/v1/chat-suggest' end,
      body := jsonb_build_object('message_id', new.id),
      headers := jsonb_build_object('content-type', 'application/json', 'x-cron-secret', v_secret),
      timeout_milliseconds := 30000);
  end if;
  -- With AI switched off the function still answers, to say so; it sends nothing to the AI.
  if v_asks then
    perform net.http_post(
      url := v_url || '/functions/v1/ai-reply',
      body := jsonb_build_object('message_id', new.id),
      headers := jsonb_build_object('content-type', 'application/json', 'x-cron-secret', v_secret),
      timeout_milliseconds := 30000);
  end if;
  return null;
exception when others then
  raise warning 'chat AI trigger skipped: %', sqlerrm;
  return null;
end $$;

-- Notifications: the assistant is named as such, and the member who asked is told it answered.
create or replace function public.tg_chat_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_text text;
  v_from text;
  v_asker uuid;
begin
  if new.kind <> 'message' then return null; end if;
  v_text := left(coalesce(
    new.body,
    case when new.photo_path is not null then 'Photo'
         when new.loc_lat is not null then 'Location: ' || coalesce(new.loc_label, 'shared on the map')
         else 'Voice message' end), 100);
  v_from := case when new.ai then 'FamilyHub AI' else public.display_name_of(new.author_id) end;
  if new.ai and new.reply_to_id is not null then
    select author_id into v_asker from public.chat_messages where id = new.reply_to_id;
  end if;
  insert into public.notifications (user_id, type, title, body, target_url, dedupe_key)
  select m.user_id, 'chat_mention',
         case when new.ai then 'FamilyHub AI answered you' else v_from || ' mentioned you' end,
         v_text, '/?message=' || new.id, 'chat:' || new.id
    from public.family_members m
   where m.family_id = new.family_id
     and (m.user_id = any (new.mentions) or m.user_id = v_asker)
  on conflict (user_id, dedupe_key) do nothing;
  insert into public.notifications (user_id, type, title, body, target_url, dedupe_key)
  select m.user_id, 'chat_message', v_from, v_text, '/', 'chat:' || new.id
    from public.family_members m
    join public.profiles p on p.id = m.user_id
   where m.family_id = new.family_id
     and m.user_id is distinct from new.author_id
     and coalesce((p.notification_prefs->>'chat')::boolean, false)
     and not coalesce((p.notification_prefs->>'chat_muted')::boolean, false)
  on conflict (user_id, dedupe_key) do nothing;
  return null;
end $$;
