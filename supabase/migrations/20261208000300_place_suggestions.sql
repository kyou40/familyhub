-- DEC-26: the assistant suggests adding a place to the family map when a new message,
-- a voice note or a video recommends one with its address ("try Village Park, Jalan SS
-- 21/37, Damansara Utama"). Videos are transcribed like voice notes, so what is said in
-- a video counts too. Accepting opens the place form on the Location page, filled in;
-- the card is marked accepted when the place is saved.

alter table public.ai_suggestions drop constraint if exists ai_suggestions_kind_check;
alter table public.ai_suggestions add constraint ai_suggestions_kind_check
  check (kind in ('event', 'reminder', 'location_request', 'place'));

alter table public.ai_usage drop constraint if exists ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check
  check (kind in ('quick_add', 'chat_check', 'translate', 'transcribe', 'reply'));

-- Videos go to the transcribe function first, like voice notes.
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
      url := v_url || case when new.voice_path is not null or new.video_path is not null
                          then '/functions/v1/transcribe' else '/functions/v1/chat-suggest' end,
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

/** Marks a place card accepted once its place is saved. */
create or replace function public.accept_place_suggestion(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  c public.ai_suggestions;
begin
  if public.my_family_id() is null then perform public.app_error('forbidden', 'not_member'); end if;
  c := public.lock_open_suggestion(p_id);
  if c.kind <> 'place' then perform public.app_error('validation_error', 'action'); end if;
  update public.ai_suggestions set status = 'accepted', acted_by = auth.uid(), acted_at = now() where id = p_id;
end $$;
revoke execute on function public.accept_place_suggestion(uuid) from public, anon;
grant execute on function public.accept_place_suggestion(uuid) to authenticated;
