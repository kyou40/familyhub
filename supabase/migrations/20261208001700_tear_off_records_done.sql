-- DEC-48: tearing off your own note records Done on the server. DEC-39 made the app record
-- Done before hiding the note, but a phone that keeps the app open runs the copy it loaded
-- until it reloads; such a phone only called tear_off_reminder, so Home hid the note while
-- the Dashboard (and everyone else) still saw it as Overdue, then Missed. Now the server
-- records Done itself when the person the reminder is for tears it off, whatever copy of
-- the app they run. Someone else tearing it off still only hides it.

create or replace function public.tear_off_reminder(p_reminder uuid, p_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_family uuid := public.my_family_id();
  r public.reminders;
  l public.reminder_logs;
begin
  select * into r from public.reminders
   where id = p_reminder and family_id = v_family and visibility = 'everyone';
  if not found then perform public.app_error('not_found'); end if;
  insert into public.reminder_tear_offs (family_id, reminder_id, occurrence_at, torn_by)
  values (v_family, p_reminder, p_at, auth.uid())
  on conflict (reminder_id, occurrence_at) do nothing;

  if auth.uid() is distinct from r.for_user_id then return; end if;
  select * into l from public.reminder_logs where reminder_id = p_reminder and scheduled_for = p_at;
  if found then
    -- Due or missed today: Done (late when it was missed), as the Done button does.
    if l.status = 'pending' or (l.status = 'missed' and now() <= l.scheduled_for + interval '24 hours') then
      perform public.act_on_occurrence(l.id, 'done');
    end if;
  elsif p_at >= r.starts_at and p_at between now() - interval '24 hours' and now() + interval '24 hours'
        and (r.end_date is null or (p_at at time zone r.time_zone)::date <= r.end_date) then
    -- Not logged yet (not due, or the Scheduler has not reached it): a Done log (DEC-39).
    perform public.act_on_occurrence_at(p_reminder, p_at, 'done');
  end if;
end $$;
revoke execute on function public.tear_off_reminder(uuid, timestamptz) from public, anon;
grant execute on function public.tear_off_reminder(uuid, timestamptz) to authenticated;

-- Notes their own person already tore off in the last day, still Pending or Missed, are
-- Done as of when they were torn off.
update public.reminder_logs l set
  status = 'done',
  late = (l.status = 'missed'),
  acted_by = t.torn_by,
  acted_at = t.torn_at
from public.reminder_tear_offs t
join public.reminders r on r.id = t.reminder_id
where t.reminder_id = l.reminder_id and t.occurrence_at = l.scheduled_for
  and t.torn_by = r.for_user_id
  and l.status in ('pending', 'missed')
  and l.scheduled_for > now() - interval '24 hours';
