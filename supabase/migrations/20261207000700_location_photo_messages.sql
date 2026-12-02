-- DEC-23: location messages (posted when a member answers "where are you?"),
-- photo messages (private chat-photo bucket) and album folders.

-- 1. Message columns
alter table public.chat_messages
  add column loc_lat double precision check (loc_lat between -90 and 90),
  add column loc_lng double precision check (loc_lng between -180 and 180),
  add column loc_label text check (loc_label is null or char_length(loc_label) between 1 and 200),
  add column photo_path text,
  add column photo_thumb_path text,
  add column photo_w int check (photo_w between 1 and 10000),
  add column photo_h int check (photo_h between 1 and 10000);

-- A message is exactly one of: text, voice, photo (with an optional caption), location.
alter table public.chat_messages drop constraint chat_messages_body;
alter table public.chat_messages add constraint chat_messages_body check (
  (deleted_at is not null and body is null and voice_path is null and photo_path is null and loc_lat is null)
  or (deleted_at is null and kind = 'system' and body is not null
      and voice_path is null and photo_path is null and loc_lat is null)
  or (deleted_at is null and kind = 'message' and voice_path is null and photo_path is null and loc_lat is null
      and char_length(body) between 1 and 1000)
  or (deleted_at is null and kind = 'message' and voice_path is not null and voice_ms is not null
      and body is null and photo_path is null and loc_lat is null)
  or (deleted_at is null and kind = 'message' and photo_path is not null and photo_thumb_path is not null
      and voice_path is null and loc_lat is null and (body is null or char_length(body) between 1 and 1000))
  or (deleted_at is null and kind = 'message' and loc_lat is not null and loc_lng is not null
      and body is null and voice_path is null and photo_path is null));

grant insert (family_id, body, reply_to_id, voice_path, voice_ms, mentions,
              loc_lat, loc_lng, loc_label, photo_path, photo_thumb_path, photo_w, photo_h)
  on public.chat_messages to authenticated;

-- 2. Photo bucket: <family_id>/<author_id>/<id>.jpg and <id>_thumb.jpg
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-photo', 'chat-photo', false, 8 * 1024 * 1024, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy chat_photo_read_family on storage.objects for select to authenticated
  using (bucket_id = 'chat-photo' and (storage.foldername(name))[1] = public.my_family_id()::text);
create policy chat_photo_upload_own on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-photo'
              and (storage.foldername(name))[1] = public.my_family_id()::text
              and (storage.foldername(name))[2] = auth.uid()::text);
create policy chat_photo_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'chat-photo' and (storage.foldername(name))[2] = auth.uid()::text);

-- 3. Insert rules
create or replace function public.tg_chat_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_own text;
begin
  if new.kind = 'message' then
    new.author_id := auth.uid();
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
    if (select count(*) from public.chat_messages m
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
     set body = null, voice_path = null, voice_ms = null,
         photo_path = null, photo_thumb_path = null, photo_w = null, photo_h = null,
         loc_lat = null, loc_lng = null, loc_label = null,
         deleted_at = now(), pinned = false, pinned_at = null
   where id = p_id;
end $$;

create or replace function public.tg_chat_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_text text;
begin
  if new.kind <> 'message' then return null; end if;
  v_text := left(coalesce(
    new.body,
    case when new.photo_path is not null then 'Photo'
         when new.loc_lat is not null then 'Location: ' || coalesce(new.loc_label, 'shared on the map')
         else 'Voice message' end), 100);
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

-- 4. Album folders
create table public.album_folders (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  created_by uuid,
  created_at timestamptz not null default now(),
  foreign key (family_id, created_by) references public.family_members (family_id, user_id)
    on delete set null (created_by)
);
create index album_folders_family_idx on public.album_folders (family_id, created_at);
create trigger album_folders_signal after insert or update or delete on public.album_folders
  for each row execute function public.tg_signal_family();

alter table public.album_photos add column folder_id uuid references public.album_folders (id) on delete set null;
create index album_photos_folder_idx on public.album_photos (folder_id);

create or replace function public.create_album_folder(p_name text)
returns public.album_folders language plpgsql security definer set search_path = '' as $$
declare
  v_family uuid := public.my_family_id();
  v public.album_folders;
begin
  if v_family is null then perform public.app_error('forbidden', 'not_member'); end if;
  if (select count(*) from public.album_folders where family_id = v_family) >= 100 then
    perform public.app_error('conflict', 'too_many_folders');
  end if;
  insert into public.album_folders (family_id, name, created_by)
  values (v_family, btrim(p_name), auth.uid()) returning * into v;
  return v;
end $$;

/** Any member can rename or remove a folder; removing keeps its photos in All photos. */
create or replace function public.rename_album_folder(p_id uuid, p_name text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.album_folders set name = btrim(p_name) where id = p_id and family_id = public.my_family_id();
  if not found then perform public.app_error('not_found'); end if;
end $$;

create or replace function public.delete_album_folder(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.album_folders where id = p_id and family_id = public.my_family_id();
  if not found then perform public.app_error('not_found'); end if;
end $$;

/** Moves a photo into a folder (or out of all folders with null); any member can sort. */
create or replace function public.set_photo_folder(p_photo uuid, p_folder uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_family uuid := public.my_family_id();
begin
  if p_folder is not null and not exists (select 1 from public.album_folders where id = p_folder and family_id = v_family) then
    perform public.app_error('not_found');
  end if;
  update public.album_photos set folder_id = p_folder where id = p_photo and family_id = v_family;
  if not found then perform public.app_error('not_found'); end if;
end $$;

-- add_album_photo gains a folder.
drop function public.add_album_photo(uuid, text, int, int);
create or replace function public.add_album_photo(
  p_id uuid, p_caption text, p_width int, p_height int, p_folder uuid default null)
returns public.album_photos language plpgsql security definer set search_path = '' as $$
declare
  v_family uuid := public.my_family_id();
  v_dir text;
  v public.album_photos;
begin
  if v_family is null then perform public.app_error('forbidden', 'not_member'); end if;
  if (select count(*) from public.album_photos where family_id = v_family) >= 1000 then
    perform public.app_error('conflict', 'album_full');
  end if;
  if p_folder is not null and not exists (select 1 from public.album_folders where id = p_folder and family_id = v_family) then
    perform public.app_error('not_found');
  end if;
  v_dir := v_family::text || '/' || auth.uid()::text || '/' || p_id::text;
  if not exists (select 1 from storage.objects where bucket_id = 'family-album' and name = v_dir || '.jpg')
     or not exists (select 1 from storage.objects where bucket_id = 'family-album' and name = v_dir || '_thumb.jpg') then
    perform public.app_error('validation_error', 'photo_not_uploaded');
  end if;
  insert into public.album_photos (id, family_id, uploaded_by, path, thumb_path, caption, width, height, folder_id)
  values (p_id, v_family, auth.uid(), v_dir || '.jpg', v_dir || '_thumb.jpg',
          nullif(btrim(coalesce(p_caption, '')), ''), p_width, p_height, p_folder)
  returning * into v;
  return v;
end $$;

alter table public.album_folders enable row level security;
revoke all on public.album_folders from anon, authenticated;
create policy album_folders_select_family on public.album_folders for select to authenticated
  using (family_id = public.my_family_id());
grant select on public.album_folders to authenticated;
grant all on public.album_folders to service_role;

revoke execute on function public.create_album_folder(text) from public, anon;
revoke execute on function public.rename_album_folder(uuid, text) from public, anon;
revoke execute on function public.delete_album_folder(uuid) from public, anon;
revoke execute on function public.set_photo_folder(uuid, uuid) from public, anon;
revoke execute on function public.add_album_photo(uuid, text, int, int, uuid) from public, anon;
grant execute on function public.create_album_folder(text) to authenticated;
grant execute on function public.rename_album_folder(uuid, text) to authenticated;
grant execute on function public.delete_album_folder(uuid) to authenticated;
grant execute on function public.set_photo_folder(uuid, uuid) to authenticated;
grant execute on function public.add_album_photo(uuid, text, int, int, uuid) to authenticated;
