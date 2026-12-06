-- Editing who a reminder is for (FR-035). The edit form offers For, but update_reminder
-- never saved it: the change was dropped without a word. It is now saved, checked to be a
-- member of the family, and the reminder takes the time zone of the person it is now for
-- (as create_reminder does). An Only us lock belongs to the person it was for (FR-046), so
-- it lifts when the reminder moves to someone else. Leaving For out keeps it.

create or replace function public.update_reminder(p_id uuid, p_reminder jsonb, p_if_updated_at timestamptz)
returns public.reminders language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_family uuid := public.my_family_id();
  v public.reminders;
  v_for uuid;
  v_tz text;
  v_scope text;
  v_alert uuid;
begin
  select * into v from public.reminders where id = p_id and family_id = v_family for update;
  if not found then perform public.app_error('not_found'); end if;
  if v_uid is distinct from v.for_user_id and v_uid is distinct from v.created_by then
    perform public.app_error('forbidden');
  end if;
  if p_if_updated_at is not null and v.updated_at <> p_if_updated_at then
    perform public.app_error('conflict', 'stale');
  end if;
  v_for := coalesce(nullif(p_reminder->>'for_user_id', '')::uuid, v.for_user_id);
  if v_for is distinct from v.for_user_id then
    perform public.check_participants(v_family, array[v_for]);
    select coalesce(time_zone, 'Asia/Kuala_Lumpur') into v_tz from public.profiles where id = v_for;
  end if;
  v_scope := coalesce(p_reminder->>'alert_scope', v.alert_scope);
  v_alert := case when v_scope = 'member'
                  then coalesce(nullif(p_reminder->>'alert_user_id', '')::uuid, v.alert_user_id) end;
  perform public.check_reminder_fields(
    p_reminder || jsonb_build_object('alert_scope', v_scope, 'alert_user_id', v_alert), v_family);

  update public.reminders set
    for_user_id = v_for,
    time_zone = coalesce(v_tz, v.time_zone),
    visibility_locked = case when v_for is distinct from v.for_user_id then false else v.visibility_locked end,
    title = btrim(p_reminder->>'title'),
    note = coalesce(p_reminder->>'note', ''),
    category = coalesce(p_reminder->>'category', v.category),
    starts_at = (p_reminder->>'starts_at')::timestamptz,
    repeat_rule = nullif(p_reminder->'repeat_rule', 'null'::jsonb),
    end_date = nullif(p_reminder->>'end_date', '')::date,
    alert_scope = v_scope,
    alert_user_id = v_alert,
    updated_at = now()
  where id = p_id
  returning * into v;
  return v;
end $$;
revoke execute on function public.update_reminder(uuid, jsonb, timestamptz) from public, anon;
grant execute on function public.update_reminder(uuid, jsonb, timestamptz) to authenticated;
