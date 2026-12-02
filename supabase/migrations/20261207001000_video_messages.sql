-- DEC-25: videos in the chat, picked from the + menu with photos. The file is sent as
-- recorded (no re-encoding), up to 50 MB, with a poster image made in the browser, in
-- the private chat-video bucket under <family_id>/<author_id>/.

alter table public.chat_messages
  add column video_path text,
  add column video_thumb_path text,
  add column video_ms int check (video_ms between 0 and 3600000),
  add column video_w int check (video_w between 1 and 10000),
  add column video_h int check (video_h between 1 and 10000);

-- A message is exactly one of: text, voice, photo, video (photo and video with an optional caption), location.
alter table public.chat_messages drop constraint chat_messages_body;
alter table public.chat_messages add constraint chat_messages_body check (
  (deleted_at is not null and body is null and voice_path is null and photo_path is null and video_path is null and loc_lat is null)
  or (deleted_at is null and kind = 'system' and body is not null
      and voice_path is null and photo_path is null and video_path is null and loc_lat is null)
  or (deleted_at is null and kind = 'message' and voice_path is null and photo_path is null and video_path is null
      and loc_lat is null and char_length(body) between 1 and 1000)
  or (deleted_at is null and kind = 'message' and voice_path is not null and voice_ms is not null
      and body is null and photo_path is null and video_path is null and loc_lat is null)
  or (deleted_at is null and kind = 'message' and photo_path is not null and photo_thumb_path is not null
      and voice_path is null and video_path is null and loc_lat is null
      and (body is null or char_length(body) between 1 and 1000))
  or (deleted_at is null and kind = 'message' and video_path is not null and video_thumb_path is not null
      and voice_path is null and photo_path is null and loc_lat is null
      and (body is null or char_length(body) between 1 and 1000))
  or (deleted_at is null and kind = 'message' and loc_lat is not null and loc_lng is not null
      and body is null and voice_path is null and photo_path is null and video_path is null));
alter table public.chat_messages drop constraint chat_messages_ai;
alter table public.chat_messages add constraint chat_messages_ai check (
  not ai or (author_id is null and kind = 'message' and voice_path is null and photo_path is null
             and video_path is null and loc_lat is null));

grant insert (family_id, body, reply_to_id, voice_path, voice_ms, mentions,
              loc_lat, loc_lng, loc_label, photo_path, photo_thumb_path, photo_w, photo_h,
              video_path, video_thumb_path, video_ms, video_w, video_h)
  on public.chat_messages to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-video', 'chat-video', false, 50 * 1024 * 1024,
        array['video/mp4', 'video/webm', 'video/quicktime', 'video/3gpp', 'image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy chat_video_read_family on storage.objects for select to authenticated
  using (bucket_id = 'chat-video' and (storage.foldername(name))[1] = public.my_family_id()::text);
create policy chat_video_upload_own on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-video'
              and (storage.foldername(name))[1] = public.my_family_id()::text
              and (storage.foldername(name))[2] = auth.uid()::text);
create policy chat_video_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'chat-video' and (storage.foldername(name))[2] = auth.uid()::text);

-- Insert rules as in 20261207000900, plus the video branch.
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
      new.video_thumb_path := null; new.video_ms := null; new.video_w := null; new.video_h := null;
    elsif new.video_path is not null then
      -- DEC-25: a video and its poster image, both the author's own uploads.
      if left(new.video_path, length(v_own)) <> v_own
         or left(coalesce(new.video_thumb_path, ''), length(v_own)) <> v_own
         or not exists (select 1 from storage.objects o where o.bucket_id = 'chat-video' and o.name = new.video_path)
         or not exists (select 1 from storage.objects o where o.bucket_id = 'chat-video' and o.name = new.video_thumb_path) then
        perform public.app_error('validation_error', 'video_not_uploaded');
      end if;
      new.body := nullif(regexp_replace(coalesce(new.body, ''), '^\s+|\s+$', '', 'g'), '');
      new.voice_ms := null;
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
      new.video_thumb_path := null; new.video_ms := null; new.video_w := null; new.video_h := null;
    elsif new.loc_lat is not null or new.loc_lng is not null then
      if new.loc_lat is null or new.loc_lng is null then perform public.app_error('validation_error', 'location'); end if;
      new.body := null;
      new.voice_ms := null;
      new.loc_label := nullif(left(regexp_replace(coalesce(new.loc_label, ''), '^\s+|\s+$', '', 'g'), 200), '');
      new.video_thumb_path := null; new.video_ms := null; new.video_w := null; new.video_h := null;
    else
      new.video_thumb_path := null; new.video_ms := null; new.video_w := null; new.video_h := null;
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
     set body = null, voice_path = null, voice_ms = null, voice_text = null,
         photo_path = null, photo_thumb_path = null, photo_w = null, photo_h = null,
         video_path = null, video_thumb_path = null, video_ms = null, video_w = null, video_h = null,
         loc_lat = null, loc_lng = null, loc_label = null,
         deleted_at = now(), pinned = false, pinned_at = null
   where id = p_id;
end $$;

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
         when new.video_path is not null then 'Video'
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
