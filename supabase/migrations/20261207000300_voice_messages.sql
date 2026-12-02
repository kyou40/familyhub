-- Voice messages (DEC-21). Recordings live in the private bucket chat-voice under
-- <family_id>/<author_id>/<file>; only members of that family can play them.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-voice', 'chat-voice', false, 5 * 1024 * 1024,
        array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/aac', 'audio/wav'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy chat_voice_read_family on storage.objects for select to authenticated
  using (bucket_id = 'chat-voice' and (storage.foldername(name))[1] = public.my_family_id()::text);
create policy chat_voice_upload_own on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-voice'
              and (storage.foldername(name))[1] = public.my_family_id()::text
              and (storage.foldername(name))[2] = auth.uid()::text);
create policy chat_voice_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'chat-voice' and (storage.foldername(name))[2] = auth.uid()::text);

alter table public.chat_messages
  add column voice_path text,
  add column voice_ms int check (voice_ms between 1 and 120000);

-- A message is text or a voice note; a deleted message keeps neither.
alter table public.chat_messages drop constraint chat_messages_body;
alter table public.chat_messages add constraint chat_messages_body check (
  (deleted_at is not null and body is null and voice_path is null)
  or (deleted_at is null and kind = 'system' and body is not null and voice_path is null)
  or (deleted_at is null and kind = 'message' and voice_path is null and char_length(body) between 1 and 1000)
  or (deleted_at is null and kind = 'message' and voice_path is not null and body is null and voice_ms is not null));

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

-- Deleting clears the voice note too; the app removes the file from storage.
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
     set body = null, voice_path = null, voice_ms = null, deleted_at = now(), pinned = false, pinned_at = null
   where id = p_id;
end $$;

grant insert (family_id, body, reply_to_id, voice_path, voice_ms) on public.chat_messages to authenticated;
