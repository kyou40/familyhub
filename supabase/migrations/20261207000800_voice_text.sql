-- Voice to text (DEC-24). A voice message gets a transcript from the AI service
-- (ILMU speech recognition): automatically while AI suggestions are on, so the
-- assistant can read voice notes too, or on demand when a member taps Convert to text.
-- Only the server writes it.
alter table public.chat_messages
  add column voice_text text check (voice_text is null or char_length(voice_text) <= 4000);

-- A deleted voice message loses its transcript with its recording.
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
         loc_lat = null, loc_lng = null, loc_label = null,
         deleted_at = now(), pinned = false, pinned_at = null
   where id = p_id;
end $$;

-- New messages go to chat-suggest; a voice message goes to transcribe first, which
-- hands it on to chat-suggest once the words are known.
create or replace function public.tg_chat_after_insert_ai()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_secret text;
begin
  if new.kind <> 'message' then return null; end if;
  if not exists (select 1 from public.families where id = new.family_id and ai_suggestions_enabled) then
    return null;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'cron_secret';
  if v_url is null or v_secret is null then return null; end if;
  perform net.http_post(
    url := v_url || case when new.voice_path is not null then '/functions/v1/transcribe' else '/functions/v1/chat-suggest' end,
    body := jsonb_build_object('message_id', new.id),
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-secret', v_secret),
    timeout_milliseconds := 30000);
  return null;
exception when others then
  raise warning 'chat AI trigger skipped: %', sqlerrm;
  return null;
end $$;

alter table public.ai_usage drop constraint if exists ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check
  check (kind in ('quick_add', 'chat_check', 'translate', 'transcribe'));
