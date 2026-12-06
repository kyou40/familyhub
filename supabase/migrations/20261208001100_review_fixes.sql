-- Final review fixes (plan Task 31, 6 December).
--
-- C1. A member who is the chosen alert recipient of a reminder could not leave the family
--     or delete their account: the foreign key set alert_user_id to null, which broke
--     reminders_alert (alert_scope 'member' needs a member). Before a member row goes,
--     those reminders now alert nobody, and the leaver's Find my device answers go too.
-- I3. Find my device kept every answer's position for ever, readable by the family
--     (FR-081: no history). Members read only the last 15 minutes, a job deletes older
--     answers every 5 minutes, and switching a device off deletes its answers.
-- I4. A missed-reminder alert could reach everyone for a reminder only two people may see.
--     A private reminder's Everyone alert narrows to the person who set it (or nobody when
--     it is their own), whichever way it is written.
-- M3. A location share past its end time stays unreadable by viewers even if the
--     Scheduler has not removed it yet (FR-083).

-- C1 -------------------------------------------------------------------------------------
create or replace function public.tg_member_leaving()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.reminders set alert_scope = 'none', alert_user_id = null
   where family_id = old.family_id and alert_user_id = old.user_id and alert_scope = 'member';
  delete from public.device_finds where family_id = old.family_id and owner_id = old.user_id;
  return old;
end $$;
revoke execute on function public.tg_member_leaving() from public, anon, authenticated;

create trigger family_members_leaving before delete on public.family_members
  for each row execute function public.tg_member_leaving();

-- I4 -------------------------------------------------------------------------------------
create or replace function public.tg_reminder_alert_fits()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.visibility = 'private' and new.alert_scope = 'everyone' then
    if new.created_by is not null and new.created_by is distinct from new.for_user_id then
      new.alert_scope := 'member';
      new.alert_user_id := new.created_by;
    else
      new.alert_scope := 'none';
      new.alert_user_id := null;
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.tg_reminder_alert_fits() from public, anon, authenticated;

create trigger reminders_alert_fits before insert or update on public.reminders
  for each row execute function public.tg_reminder_alert_fits();

-- Reminders already saved that way.
update public.reminders set alert_scope = alert_scope
 where visibility = 'private' and alert_scope = 'everyone';

-- I3 -------------------------------------------------------------------------------------
alter policy device_finds_select_family on public.device_finds
  using (family_id = (select public.my_family_id()) and created_at > now() - interval '15 minutes');

create or replace function public.prune_device_finds()
returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  delete from public.device_finds where created_at < now() - interval '15 minutes';
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.prune_device_finds() from public, anon, authenticated;
grant execute on function public.prune_device_finds() to service_role;

select cron.schedule('prune-device-finds', '*/5 * * * *', 'select public.prune_device_finds()');

/** Switch Find my device on or off for one of my devices. Off forgets where it was. */
create or replace function public.set_device_findable(p_endpoint text, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  update public.push_subscriptions
     set findable = coalesce(p_on, false),
         last_lat = case when p_on then last_lat end, last_lng = case when p_on then last_lng end,
         last_accuracy_m = case when p_on then last_accuracy_m end, last_seen_at = case when p_on then last_seen_at end
   where endpoint = p_endpoint and user_id = auth.uid()
  returning id into v_id;
  if v_id is null then perform public.app_error('not_found'); end if;
  if not coalesce(p_on, false) then
    delete from public.device_finds where device_id = v_id;
  end if;
end $$;

-- M3 -------------------------------------------------------------------------------------
alter policy location_shares_select on public.location_shares
  using (user_id = (select auth.uid())
         or ((expires_at is null or expires_at > now())
             and exists (select 1 from public.location_viewers v
                          where v.owner_id = location_shares.user_id and v.viewer_id = (select auth.uid()))));

select public.prune_device_finds();
