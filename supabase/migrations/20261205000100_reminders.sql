-- Reminders and their occurrences (spec D.4, G.2). Visibility is enforced by RLS
-- (FR-045); writes go through the functions below; the Scheduler (Task 22) creates
-- occurrence logs.

-- FR-038: none (null), daily, weekly on chosen days, monthly, yearly, every 2-30 days.
create or replace function public.valid_repeat_rule(r jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select r is null or jsonb_typeof(r) = 'null' or case r->>'type'
    when 'daily' then true
    when 'monthly' then true
    when 'yearly' then true
    when 'weekly' then jsonb_typeof(r->'days') = 'array'
      and jsonb_array_length(r->'days') between 1 and 7
      and not exists (select 1 from jsonb_array_elements(r->'days') d
                       where jsonb_typeof(d) <> 'number' or (d::text)::numeric not in (0, 1, 2, 3, 4, 5, 6))
    when 'interval' then jsonb_typeof(r->'every_days') = 'number'
      and (r->>'every_days')::numeric in (2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30)
    else false
  end
$$;

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  created_by uuid,
  for_user_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  note text not null default '' check (char_length(note) <= 300),
  category text not null default 'other' check (category in ('medication', 'appointment', 'other')),
  starts_at timestamptz not null,
  time_zone text not null default 'Asia/Kuala_Lumpur' check (public.is_valid_tz(time_zone)),
  repeat_rule jsonb check (public.valid_repeat_rule(repeat_rule)),
  end_date date,
  visibility text not null default 'private' check (visibility in ('private', 'everyone')),
  visibility_locked boolean not null default false,
  alert_scope text not null default 'none' check (alert_scope in ('none', 'member', 'everyone')),
  alert_user_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- C.4: the person it is for leaving deletes it; the creator or alert recipient leaving keeps it.
  foreign key (family_id, for_user_id) references public.family_members (family_id, user_id) on delete cascade,
  foreign key (family_id, created_by) references public.family_members (family_id, user_id)
    on delete set null (created_by),
  foreign key (family_id, alert_user_id) references public.family_members (family_id, user_id)
    on delete set null (alert_user_id),
  constraint reminders_alert check (alert_scope <> 'member' or alert_user_id is not null),
  constraint reminders_end check (end_date is null or end_date >= (starts_at at time zone time_zone)::date)
);
create index reminders_family_idx on public.reminders (family_id);
create index reminders_for_user_idx on public.reminders (for_user_id);
create index reminders_created_by_idx on public.reminders (created_by);
create index reminders_alert_user_idx on public.reminders (alert_user_id);
create index reminders_starts_idx on public.reminders (starts_at);

create table public.reminder_logs (
  id uuid primary key default gen_random_uuid(),
  reminder_id uuid not null references public.reminders (id) on delete cascade,
  scheduled_for timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'done', 'skipped', 'missed')),
  acted_by uuid references public.profiles (id) on delete set null,
  acted_at timestamptz,
  late boolean not null default false,
  created_at timestamptz not null default now(),
  -- FR-039: a Scheduler that runs twice creates no duplicate.
  unique (reminder_id, scheduled_for)
);
create index reminder_logs_pending_idx on public.reminder_logs (scheduled_for) where status = 'pending';
create index reminder_logs_acted_by_idx on public.reminder_logs (acted_by);

-- Who may read a reminder and its history (FR-036, FR-045).
create or replace function public.can_read_reminder(r public.reminders)
returns boolean language sql stable set search_path = '' as $$
  select r.for_user_id = auth.uid()
      or r.created_by = auth.uid()
      or r.alert_user_id = auth.uid()
      or (r.visibility = 'everyone' and r.family_id = public.my_family_id())
$$;

alter table public.reminders enable row level security;
alter table public.reminder_logs enable row level security;
revoke all on public.reminders, public.reminder_logs from anon, authenticated;
grant select, delete on public.reminders to authenticated;
grant select on public.reminder_logs to authenticated;
create policy reminders_select on public.reminders for select to authenticated
  using (public.can_read_reminder(reminders));
create policy reminders_delete on public.reminders for delete to authenticated
  using (family_id = public.my_family_id() and (for_user_id = auth.uid() or created_by = auth.uid()));
create policy reminder_logs_select on public.reminder_logs for select to authenticated
  using (exists (select 1 from public.reminders r where r.id = reminder_id));

create trigger reminders_signal after insert or update or delete on public.reminders
  for each row execute function public.tg_signal_family();

create or replace function public.tg_signal_reminder_log()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_family uuid;
begin
  select family_id into v_family from public.reminders
   where id = coalesce(new.reminder_id, old.reminder_id);
  if v_family is not null then perform public.signal_family(v_family, 'reminder_logs', tg_op); end if;
  return null;
end $$;
create trigger reminder_logs_signal after insert or update or delete on public.reminder_logs
  for each row execute function public.tg_signal_reminder_log();

-- Shared checks for create and update; raises validation_error:<field>.
create or replace function public.check_reminder_fields(p jsonb, p_family uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if char_length(btrim(coalesce(p->>'title', ''))) not between 1 and 120 then
    perform public.app_error('validation_error', 'title');
  end if;
  if p->>'starts_at' is null then perform public.app_error('validation_error', 'starts_at'); end if;
  if (p->>'starts_at')::timestamptz > now() + interval '2 years' then
    perform public.app_error('validation_error', 'starts_at');
  end if;
  if coalesce(p->>'alert_scope', 'none') = 'member' then
    perform public.check_participants(p_family, array[nullif(p->>'alert_user_id', '')::uuid]);
  end if;
end $$;

-- 300 open reminders per family (D.4): not finished one-offs and repeats not yet ended.
create or replace function public.open_reminder_count(p_family uuid)
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.reminders r
   where r.family_id = p_family
     and not (r.repeat_rule is null and exists (
           select 1 from public.reminder_logs l where l.reminder_id = r.id and l.status in ('done', 'skipped')))
     and not (r.repeat_rule is not null and r.end_date < current_date)
$$;

create or replace function public.create_reminder(p_reminder jsonb, p_suggestion_id uuid default null)
returns public.reminders language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_family uuid := public.my_family_id();
  v_for uuid;
  v_visibility text := coalesce(p_reminder->>'visibility', 'private');
  v_scope text;
  v_alert uuid;
  v_tz text;
  v public.reminders;
  c public.ai_suggestions;
begin
  if v_family is null then perform public.app_error('forbidden', 'not_member'); end if;
  v_for := coalesce(nullif(p_reminder->>'for_user_id', '')::uuid, v_uid);
  perform public.check_participants(v_family, array[v_for]);
  if v_visibility not in ('private', 'everyone') then perform public.app_error('validation_error', 'visibility'); end if;

  -- FR-037 defaults: Nobody for yourself, the setter for someone else, Everyone with Everyone.
  v_scope := coalesce(p_reminder->>'alert_scope',
                      case when v_visibility = 'everyone' then 'everyone'
                           when v_for <> v_uid then 'member' else 'none' end);
  v_alert := case when v_scope = 'member'
                  then coalesce(nullif(p_reminder->>'alert_user_id', '')::uuid, v_uid) end;
  perform public.check_reminder_fields(
    p_reminder || jsonb_build_object('alert_scope', v_scope, 'alert_user_id', v_alert), v_family);

  if public.open_reminder_count(v_family) >= 300 then
    perform public.app_error('conflict', 'reminder_limit');
  end if;
  if p_suggestion_id is not null then
    c := public.lock_open_suggestion(p_suggestion_id);
    if c.kind <> 'reminder' then perform public.app_error('validation_error', 'suggestion'); end if;
  end if;
  select coalesce(time_zone, 'Asia/Kuala_Lumpur') into v_tz from public.profiles where id = v_for;

  insert into public.reminders (family_id, created_by, for_user_id, title, note, category, starts_at,
                                time_zone, repeat_rule, end_date, visibility, alert_scope, alert_user_id)
  values (v_family, v_uid, v_for, btrim(p_reminder->>'title'), coalesce(p_reminder->>'note', ''),
          coalesce(p_reminder->>'category', 'other'), (p_reminder->>'starts_at')::timestamptz,
          coalesce(v_tz, 'Asia/Kuala_Lumpur'), nullif(p_reminder->'repeat_rule', 'null'::jsonb),
          nullif(p_reminder->>'end_date', '')::date, v_visibility, v_scope, v_alert)
  returning * into v;

  if p_suggestion_id is not null then
    update public.ai_suggestions set status = 'accepted', acted_by = v_uid, acted_at = now()
     where id = p_suggestion_id;
  end if;
  return v;
end $$;

-- Edits apply to future occurrences (FR-044); visibility has its own function.
create or replace function public.update_reminder(p_id uuid, p_reminder jsonb, p_if_updated_at timestamptz)
returns public.reminders language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_family uuid := public.my_family_id();
  v public.reminders;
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
  v_scope := coalesce(p_reminder->>'alert_scope', v.alert_scope);
  v_alert := case when v_scope = 'member'
                  then coalesce(nullif(p_reminder->>'alert_user_id', '')::uuid, v.alert_user_id) end;
  perform public.check_reminder_fields(
    p_reminder || jsonb_build_object('alert_scope', v_scope, 'alert_user_id', v_alert), v_family);

  update public.reminders set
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

-- FR-046: the person it is for decides; their Only us locks out the setter.
create or replace function public.set_reminder_visibility(p_id uuid, p_visibility text)
returns public.reminders language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v public.reminders;
begin
  if p_visibility not in ('private', 'everyone') then
    perform public.app_error('validation_error', 'visibility');
  end if;
  select * into v from public.reminders where id = p_id and family_id = public.my_family_id() for update;
  if not found then perform public.app_error('not_found'); end if;

  if v_uid = v.for_user_id then
    update public.reminders set
      visibility = p_visibility,
      visibility_locked = (p_visibility = 'private' and v.created_by is distinct from v.for_user_id),
      updated_at = now()
    where id = p_id returning * into v;
  elsif v_uid = v.created_by then
    if p_visibility = 'everyone' and v.visibility_locked then
      perform public.app_error('conflict', 'visibility_locked');
    end if;
    update public.reminders set visibility = p_visibility, updated_at = now()
     where id = p_id returning * into v;
  else
    perform public.app_error('forbidden');
  end if;

  perform public.audit(v.family_id, 'reminder_visibility', 'reminder', v.id,
                       jsonb_build_object('visibility', p_visibility));
  return v;
end $$;

-- Done / Skip on one occurrence (FR-041, FR-043). The first action wins.
create or replace function public.act_on_occurrence(p_log_id uuid, p_action text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  l public.reminder_logs;
  r public.reminders;
begin
  if p_action not in ('done', 'skip') then perform public.app_error('validation_error', 'action'); end if;
  select * into l from public.reminder_logs where id = p_log_id for update;
  if not found then perform public.app_error('not_found'); end if;
  select * into r from public.reminders where id = l.reminder_id and family_id = public.my_family_id();
  if not found then perform public.app_error('not_found'); end if;
  if v_uid is distinct from r.for_user_id then perform public.app_error('forbidden'); end if;

  if l.status in ('done', 'skipped') or (l.status = 'missed' and p_action = 'skip') then
    return jsonb_build_object('log', to_jsonb(l), 'already_recorded', true);
  end if;
  if l.status = 'missed' then
    if now() > l.scheduled_for + interval '24 hours' then
      perform public.app_error('conflict', 'too_late');
    end if;
    update public.reminder_logs set status = 'done', late = true, acted_by = v_uid, acted_at = now()
     where id = p_log_id returning * into l;
  else
    update public.reminder_logs set
      status = case when p_action = 'done' then 'done' else 'skipped' end,
      acted_by = v_uid, acted_at = now()
     where id = p_log_id returning * into l;
  end if;
  return jsonb_build_object('log', to_jsonb(l), 'already_recorded', false);
end $$;

-- FR-048: delete ticked one-off reminders now.
create or replace function public.clear_done()
returns int language plpgsql security definer set search_path = '' as $$
declare v_count int;
begin
  delete from public.reminders r
   where r.family_id = public.my_family_id()
     and (r.for_user_id = auth.uid() or r.created_by = auth.uid())
     and r.repeat_rule is null
     and (select l.status from public.reminder_logs l where l.reminder_id = r.id
           order by l.scheduled_for desc limit 1) = 'done';
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- AC-9.3: replaces Day 3's stub. Reminders keep their wall-clock time in the new zone.
create or replace function public.tg_profile_tz_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.reminders
     set starts_at = (starts_at at time zone old.time_zone) at time zone new.time_zone,
         time_zone = new.time_zone
   where for_user_id = new.id;
  return new;
end $$;

revoke execute on function public.check_reminder_fields(jsonb, uuid) from public, anon, authenticated;
revoke execute on function public.open_reminder_count(uuid) from public, anon, authenticated;
revoke execute on function public.create_reminder(jsonb, uuid) from public, anon;
revoke execute on function public.update_reminder(uuid, jsonb, timestamptz) from public, anon;
revoke execute on function public.set_reminder_visibility(uuid, text) from public, anon;
revoke execute on function public.act_on_occurrence(uuid, text) from public, anon;
revoke execute on function public.clear_done() from public, anon;
grant execute on function public.create_reminder(jsonb, uuid) to authenticated;
grant execute on function public.update_reminder(uuid, jsonb, timestamptz) to authenticated;
grant execute on function public.set_reminder_visibility(uuid, text) to authenticated;
grant execute on function public.act_on_occurrence(uuid, text) to authenticated;
grant execute on function public.clear_done() to authenticated;
grant execute on function public.can_read_reminder(public.reminders) to authenticated;
grant execute on function public.valid_repeat_rule(jsonb) to authenticated;
