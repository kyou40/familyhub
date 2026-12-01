-- chat-suggest waits about 5 s before checking (FR-066), and up to 15 s when newer
-- messages keep arriving, so pg_net's default 5 s timeout cut every call short on the
-- hosted project (some calls also spent seconds on DNS). Allow 30 s.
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
    url := v_url || '/functions/v1/chat-suggest',
    body := jsonb_build_object('message_id', new.id),
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-secret', v_secret),
    timeout_milliseconds := 30000);
  return null;
exception when others then
  raise warning 'chat-suggest trigger skipped: %', sqlerrm;
  return null;
end $$;
