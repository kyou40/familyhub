-- Account: password check and deletion (FR-008, FR-009); profile time zone hook.

create or replace function public.verify_password(p_password text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select u.encrypted_password = extensions.crypt(p_password, u.encrypted_password)
      from auth.users u where u.id = auth.uid()), false)
$$;

-- Deletes the caller's account. Cascades remove the profile, membership,
-- reminders set for them, location share, push subscriptions and
-- notifications; chat messages stay as Former member; a last member's family
-- goes with them (C.4 rule 3).
create or replace function public.delete_my_account(p_password text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_family uuid := public.my_family_id();
begin
  if v_uid is null then perform public.app_error('unauthenticated'); end if;
  if (select is_demo from public.profiles where id = v_uid) then
    perform public.app_error('forbidden', 'demo');
  end if;
  if not public.verify_password(p_password) then
    perform public.app_error('validation_error', 'password');
  end if;
  perform public.audit(v_family, 'account_deleted', 'profile', v_uid);
  if v_family is not null then
    perform public.post_system_line(v_family, public.display_name_of(v_uid) || ' left the family');
  end if;
  delete from auth.users where id = v_uid;
end $$;

-- Replaced by the reminders migration to move future occurrences (AC-9.3).
create or replace function public.tg_profile_tz_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  return new;
end $$;

create trigger profiles_time_zone_change after update of time_zone on public.profiles
  for each row when (new.time_zone is distinct from old.time_zone)
  execute function public.tg_profile_tz_change();

revoke execute on function public.verify_password(text) from public, anon;
revoke execute on function public.delete_my_account(text) from public, anon;
grant execute on function public.verify_password(text) to authenticated;
grant execute on function public.delete_my_account(text) to authenticated;
