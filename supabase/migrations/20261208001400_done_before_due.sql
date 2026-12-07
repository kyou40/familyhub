-- DEC-39: swiping your own note away records Done even when the Scheduler has not logged
-- that occurrence yet (it logs one when it falls due). Before, a note torn off early was
-- only hidden: the Scheduler then logged it, and after 30 minutes the family saw Missed.
-- The log is created here as Done; the Scheduler's later insert for the same occurrence
-- does nothing (unique (reminder_id, scheduled_for)), so no alert goes out either.

create or replace function public.act_on_occurrence_at(p_reminder uuid, p_at timestamptz, p_action text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r public.reminders;
  l public.reminder_logs;
begin
  if p_action not in ('done', 'skip') then perform public.app_error('validation_error', 'action'); end if;
  select * into r from public.reminders where id = p_reminder and family_id = public.my_family_id();
  if not found then perform public.app_error('not_found'); end if;
  if v_uid is distinct from r.for_user_id then perform public.app_error('forbidden'); end if;
  -- Today's notes only: a day either side, never before the reminder starts or after it ends.
  if p_at is null or p_at < r.starts_at
     or p_at > now() + interval '24 hours' or p_at < now() - interval '24 hours'
     or (r.end_date is not null and (p_at at time zone r.time_zone)::date > r.end_date) then
    perform public.app_error('validation_error', 'at');
  end if;

  insert into public.reminder_logs (reminder_id, scheduled_for, status, acted_by, acted_at)
  values (p_reminder, p_at, case when p_action = 'done' then 'done' else 'skipped' end, v_uid, now())
  on conflict (reminder_id, scheduled_for) do nothing
  returning * into l;
  if l.id is not null then
    return jsonb_build_object('log', to_jsonb(l), 'already_recorded', false);
  end if;
  -- Already logged by the Scheduler: act on that log as before.
  select * into l from public.reminder_logs where reminder_id = p_reminder and scheduled_for = p_at;
  return public.act_on_occurrence(l.id, p_action);
end $$;
revoke execute on function public.act_on_occurrence_at(uuid, timestamptz, text) from public, anon;
grant execute on function public.act_on_occurrence_at(uuid, timestamptz, text) to authenticated;
