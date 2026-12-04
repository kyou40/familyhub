-- DEC-31: a sticky note for a reminder everyone can see, swiped off the Home panel by
-- any member, leaves everyone's panel (live). Private reminders still come off only on
-- the device that swiped them. The reminder, its alerts and the Dashboard are unchanged,
-- and the next occurrence is a new note.

create table public.reminder_tear_offs (
  family_id uuid not null references public.families (id) on delete cascade,
  reminder_id uuid not null references public.reminders (id) on delete cascade,
  occurrence_at timestamptz not null,
  torn_by uuid,
  torn_at timestamptz not null default now(),
  primary key (reminder_id, occurrence_at),
  foreign key (family_id, torn_by) references public.family_members (family_id, user_id) on delete set null (torn_by)
);
create index reminder_tear_offs_family_idx on public.reminder_tear_offs (family_id, torn_at desc);
create trigger reminder_tear_offs_signal after insert or update or delete on public.reminder_tear_offs
  for each row execute function public.tg_signal_family();

alter table public.reminder_tear_offs enable row level security;
revoke all on public.reminder_tear_offs from anon, authenticated;
create policy reminder_tear_offs_select_family on public.reminder_tear_offs for select to authenticated
  using (family_id = public.my_family_id());
grant select on public.reminder_tear_offs to authenticated;
grant all on public.reminder_tear_offs to service_role;

/** Tears one occurrence of a family-visible reminder off everyone's panel. */
create or replace function public.tear_off_reminder(p_reminder uuid, p_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_family uuid := public.my_family_id();
begin
  if not exists (select 1 from public.reminders r
                  where r.id = p_reminder and r.family_id = v_family and r.visibility = 'everyone') then
    perform public.app_error('not_found');
  end if;
  insert into public.reminder_tear_offs (family_id, reminder_id, occurrence_at, torn_by)
  values (v_family, p_reminder, p_at, auth.uid())
  on conflict (reminder_id, occurrence_at) do nothing;
end $$;
revoke execute on function public.tear_off_reminder(uuid, timestamptz) from public, anon;
grant execute on function public.tear_off_reminder(uuid, timestamptz) to authenticated;

-- Kept as long as the panel looks back (8 days), with the nightly clean-up's other trims.
create or replace function public.prune_reminder_tear_offs()
returns void language sql security definer set search_path = '' as $$
  delete from public.reminder_tear_offs where torn_at < now() - interval '9 days'
$$;
revoke execute on function public.prune_reminder_tear_offs() from public, anon, authenticated;
select cron.schedule('prune-reminder-tear-offs', '17 3 * * *', 'select public.prune_reminder_tear_offs()');
