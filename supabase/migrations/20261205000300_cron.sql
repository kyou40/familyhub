-- Scheduled jobs (spec H.4). The Scheduler runs every minute through the
-- send-reminders Edge Function; the nightly clean-up enforces the retention rules.
-- Both read the Vault secrets project_url and cron_secret (set per environment).
create extension if not exists pg_cron;

create or replace function public.call_send_reminders()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'cron_secret';
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(
    url := v_url || '/functions/v1/send-reminders',
    body := '{}'::jsonb,
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-secret', v_secret),
    timeout_milliseconds := 55000);
end $$;

create or replace function public.nightly_cleanup()
returns void language plpgsql security definer set search_path = '' as $$
begin
  -- FR-097: notifications older than 30 days.
  delete from public.notifications where created_at < now() - interval '30 days';
  -- FR-031 and FR-044: chat messages and occurrence history kept for 12 months.
  delete from public.chat_messages where created_at < now() - interval '12 months';
  delete from public.reminder_logs where scheduled_for < now() - interval '12 months';
  -- FR-048: ticked one-off reminders leave the Done section after 30 days.
  delete from public.reminders r
   where r.repeat_rule is null
     and exists (select 1 from public.reminder_logs l
                  where l.reminder_id = r.id and l.status = 'done' and l.acted_at < now() - interval '30 days')
     and not exists (select 1 from public.reminder_logs l
                      where l.reminder_id = r.id and l.status in ('pending', 'missed'));
  -- Caps only look at today; keep a little history for support.
  delete from public.ai_usage where created_at < now() - interval '35 days';
end $$;

revoke execute on function public.call_send_reminders() from public, anon, authenticated;
revoke execute on function public.nightly_cleanup() from public, anon, authenticated;

select cron.schedule('send-reminders', '* * * * *', 'select public.call_send_reminders()');
-- 03:00 in Kuala Lumpur.
select cron.schedule('nightly-cleanup', '0 19 * * *', 'select public.nightly_cleanup()');
