-- DEC-26: an event added from an AI card looks like one added by hand: the same
-- default category (Family) as the event form, instead of Other.
create or replace function public.accept_suggestion(p_id uuid, p_action text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  c public.ai_suggestions;
  v_auto boolean;
  v_tz text;
  v_date date;
  v_time time;
  v_person uuid;
  v_event public.events;
begin
  if public.my_family_id() is null then perform public.app_error('forbidden', 'not_member'); end if;
  c := public.lock_open_suggestion(p_id);
  if p_action is distinct from c.kind then perform public.app_error('validation_error', 'action'); end if;
  v_date := nullif(c.details->>'date', '')::date;
  v_time := nullif(c.details->>'time', '')::time;
  select coalesce(time_zone, 'Asia/Kuala_Lumpur'), ai_events_without_asking
    into v_tz, v_auto from public.profiles where id = v_uid;

  if c.kind = 'reminder' then
    -- Nothing is saved until the member taps Save in the reminder form.
    return jsonb_build_object('form', jsonb_build_object(
      'title', c.title, 'category', 'other', 'for_user_id', v_uid, 'suggestion_id', c.id,
      'starts_at', case when v_date is not null and v_time is not null
                        then to_jsonb(((v_date + v_time)::timestamp at time zone v_tz)) end));
  end if;

  if not coalesce(v_auto, false) or v_date is null then
    return jsonb_build_object('preview', c.details || jsonb_build_object('id', c.id, 'title', c.title));
  end if;

  -- FR-102: Add AI events without asking saves at once.
  select user_id into v_person from public.family_members
   where family_id = c.family_id and user_id = nullif(c.details->>'person_id', '')::uuid;
  v_event := public.create_event(
    case when v_time is null
      then jsonb_build_object('title', c.title, 'all_day', true, 'start_date', v_date, 'category', 'family')
      else jsonb_build_object('title', c.title, 'all_day', false, 'category', 'family',
                              'starts_at', ((v_date + v_time)::timestamp at time zone v_tz))
    end,
    case when v_person is null then '{}'::uuid[] else array[v_person] end,
    c.id);
  return jsonb_build_object('event', to_jsonb(v_event));
end $$;

-- Events added from cards so far were all given Other; they take the form's default too.
update public.events set category = 'family' where source = 'ai_suggestion' and category = 'other';
