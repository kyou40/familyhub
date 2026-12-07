-- DEC-56: the author of a typed message (or of a photo or video caption) can edit its
-- words. The message records when it was last edited, and the new words get the AI check
-- again (chat-suggest with edited: true), so "Add reminder exercise..." fixed to
-- "Add reminder me daily exercise" still gets its card. Mentions stay as they were sent.

alter table public.chat_messages add column edited_at timestamptz;

create or replace function public.edit_message(p_id uuid, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.chat_messages;
  v_body text := nullif(btrim(p_body), '');
  v_url text;
  v_secret text;
begin
  select * into v from public.chat_messages where id = p_id and family_id = public.my_family_id();
  if not found or v.deleted_at is not null then perform public.app_error('not_found'); end if;
  if v.kind <> 'message' or v.ai or v.author_id is distinct from auth.uid()
     or v.voice_path is not null or v.loc_lat is not null then
    perform public.app_error('forbidden');
  end if;
  if v_body is not distinct from v.body then return; end if;
  -- A typed message cannot be emptied (delete it instead); a caption may be removed. The
  -- body check on the table keeps the 1000 character limit.
  if v_body is null and v.photo_path is null and v.video_path is null then
    perform public.app_error('validation_error');
  end if;
  update public.chat_messages set body = v_body, edited_at = now() where id = p_id;

  if exists (select 1 from public.families where id = v.family_id and ai_suggestions_enabled) then
    select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
    select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'cron_secret';
    if v_url is not null and v_secret is not null then
      begin
        perform net.http_post(
          url := v_url || '/functions/v1/chat-suggest',
          body := jsonb_build_object('message_id', p_id, 'edited', true),
          headers := jsonb_build_object('content-type', 'application/json', 'x-cron-secret', v_secret),
          timeout_milliseconds := 30000);
      exception when others then
        raise warning 'chat AI check after edit skipped: %', sqlerrm;
      end;
    end if;
  end if;
end $$;
revoke execute on function public.edit_message(uuid, text) from public, anon;
grant execute on function public.edit_message(uuid, text) to authenticated;
