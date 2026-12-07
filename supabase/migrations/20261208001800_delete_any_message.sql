-- DEC-53: any member can delete a chat message, and the message records who deleted it.
-- A message its own author deleted leaves the chat for everyone; one deleted by someone
-- else shows "Message deleted by …" (the app decides which from deleted_by).

alter table public.chat_messages add column deleted_by uuid;
alter table public.chat_messages
  add constraint chat_messages_deleted_by_fkey foreign key (family_id, deleted_by)
  references public.family_members (family_id, user_id) on delete set null (deleted_by);

-- Until now only authors could delete, so every deleted message was deleted by its author.
update public.chat_messages set deleted_by = author_id where deleted_at is not null and deleted_by is null;

create or replace function public.delete_message(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.chat_messages;
begin
  select * into v from public.chat_messages where id = p_id and family_id = public.my_family_id();
  if not found then perform public.app_error('not_found'); end if;
  if v.kind <> 'message' then perform public.app_error('forbidden'); end if;
  if v.deleted_at is not null then return; end if;
  update public.chat_messages
     set body = null, voice_path = null, voice_ms = null, voice_text = null,
         photo_path = null, photo_thumb_path = null, photo_w = null, photo_h = null,
         video_path = null, video_thumb_path = null, video_ms = null, video_w = null, video_h = null,
         loc_lat = null, loc_lng = null, loc_label = null,
         deleted_at = now(), deleted_by = auth.uid(), pinned = false, pinned_at = null
   where id = p_id;
end $$;
revoke execute on function public.delete_message(uuid) from public, anon;
grant execute on function public.delete_message(uuid) to authenticated;

-- The files of a message someone else deleted: any member of the family may remove a chat
-- file in the family's folder that no message refers to any more (delete_message clears
-- the paths first), so the photo, voice note or video goes too. Albums keep their own copies.
create or replace function public.chat_file_unused(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.chat_messages m
     where m.family_id = public.my_family_id()
       and p_name in (m.photo_path, m.photo_thumb_path, m.voice_path, m.video_path, m.video_thumb_path))
$$;
revoke execute on function public.chat_file_unused(text) from public, anon;
grant execute on function public.chat_file_unused(text) to authenticated;

create policy chat_files_delete_unused on storage.objects for delete to authenticated
  using (bucket_id in ('chat-photo', 'chat-voice', 'chat-video')
         and (storage.foldername(name))[1] = (select public.my_family_id())::text
         and public.chat_file_unused(name));
