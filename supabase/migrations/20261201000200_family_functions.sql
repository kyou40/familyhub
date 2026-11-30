-- Family functions: create, invite, preview, accept, leave (spec D.2, I.2).
-- All are security definer so they can enforce rules row-level security
-- cannot express; each re-checks the caller itself.

create or replace function public.gen_invite_code()
returns text language plpgsql volatile set search_path = '' as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_bytes bytea := extensions.gen_random_bytes(8);
  v_code text := '';
begin
  for i in 0..7 loop
    v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 31) + 1, 1);
  end loop;
  return v_code;
end $$;

create or replace function public.create_family(p_name text, p_avatar_kind text, p_avatar_value text)
returns public.families language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_family public.families;
begin
  if v_uid is null then perform public.app_error('unauthenticated'); end if;
  if not public.is_verified() then perform public.app_error('forbidden', 'unverified'); end if;
  if exists (select 1 from public.family_members where user_id = v_uid) then
    perform public.app_error('conflict', 'already_member');
  end if;

  insert into public.families (name, avatar_kind, avatar_value, created_by)
  values (btrim(p_name), coalesce(p_avatar_kind, 'color'), coalesce(p_avatar_value, 'sky'), v_uid)
  returning * into v_family;
  insert into public.family_members (family_id, user_id) values (v_family.id, v_uid);
  perform public.audit(v_family.id, 'family_created', 'family', v_family.id);
  return v_family;
end $$;

create or replace function public.create_invite()
returns table (id uuid, code text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_family uuid := public.my_family_id();
  v_row public.invites;
begin
  if v_family is null then perform public.app_error('forbidden', 'not_member'); end if;
  if (select count(*) from public.invites i
       where i.family_id = v_family and i.used_at is null and i.revoked_at is null
         and i.expires_at > now()) >= 10 then
    perform public.app_error('conflict', 'invite_limit');
  end if;

  loop
    begin
      insert into public.invites (family_id, code, created_by)
      values (v_family, public.gen_invite_code(), v_uid)
      returning * into v_row;
      exit;
    exception when unique_violation then
      -- a code collision is astronomically rare; try again
    end;
  end loop;

  perform public.audit(v_family, 'invite_created', 'invite', v_row.id);
  return query select v_row.id, v_row.code, v_row.expires_at;
end $$;

create or replace function public.revoke_invite(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.invites;
begin
  select * into v_inv from public.invites where id = p_id and family_id = public.my_family_id();
  if not found then perform public.app_error('not_found'); end if;
  if v_inv.created_by is distinct from auth.uid() then perform public.app_error('forbidden'); end if;
  update public.invites set revoked_at = now()
   where id = p_id and revoked_at is null and used_at is null;
  perform public.audit(v_inv.family_id, 'invite_revoked', 'invite', p_id);
end $$;

-- Preview before joining. Returns the invite's state so the join screen can
-- explain an expired, used or revoked code (E.7). Unknown codes return no rows
-- and count as wrong attempts for signed-in callers. Only this function records
-- attempts: accept_invite raises on a bad code, which would roll back an insert.
create or replace function public.preview_invite(p_code text)
returns table (family_name text, avatar_kind text, avatar_value text, inviter_name text, status text)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(btrim(coalesce(p_code, '')));
begin
  if v_uid is not null and (select count(*) from public.invite_attempts a
       where a.user_id = v_uid and a.created_at > now() - interval '1 hour') >= 5 then
    perform public.app_error('rate_limited');
  end if;

  return query
    select f.name, f.avatar_kind, f.avatar_value, public.display_name_of(i.created_by),
           case when i.used_at is not null then 'used'
                when i.revoked_at is not null then 'revoked'
                when i.expires_at <= now() then 'expired'
                else 'valid' end
      from public.invites i
      join public.families f on f.id = i.family_id
     where i.code = v_code;

  if not found and v_uid is not null then
    insert into public.invite_attempts (user_id) values (v_uid);
  end if;
end $$;

create or replace function public.accept_invite(p_code text)
returns public.families language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_inv public.invites;
  v_family public.families;
begin
  if v_uid is null then perform public.app_error('unauthenticated'); end if;
  if not public.is_verified() then perform public.app_error('forbidden', 'unverified'); end if;
  if (select count(*) from public.invite_attempts a
       where a.user_id = v_uid and a.created_at > now() - interval '1 hour') >= 5 then
    perform public.app_error('rate_limited');
  end if;

  select * into v_inv from public.invites where code = v_code for update;
  if not found then perform public.app_error('invite_invalid', 'not_found'); end if;
  if exists (select 1 from public.family_members where user_id = v_uid) then
    perform public.app_error('invite_invalid', 'already_member');
  end if;
  if v_inv.used_at is not null then perform public.app_error('invite_invalid', 'used'); end if;
  if v_inv.revoked_at is not null then perform public.app_error('invite_invalid', 'revoked'); end if;
  if v_inv.expires_at <= now() then perform public.app_error('invite_invalid', 'expired'); end if;
  if (select count(*) from public.family_members where family_id = v_inv.family_id) >= 20 then
    perform public.app_error('invite_invalid', 'family_full');
  end if;

  insert into public.family_members (family_id, user_id) values (v_inv.family_id, v_uid);
  update public.invites set used_by = v_uid, used_at = now() where id = v_inv.id;
  perform public.post_system_line(v_inv.family_id, public.display_name_of(v_uid) || ' joined the family');
  perform public.audit(v_inv.family_id, 'invite_used', 'invite', v_inv.id);

  select * into v_family from public.families where id = v_inv.family_id;
  return v_family;
end $$;

create or replace function public.leave_family()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_family uuid := public.my_family_id();
begin
  if v_family is null then perform public.app_error('not_found'); end if;
  perform public.post_system_line(v_family, public.display_name_of(v_uid) || ' left the family');
  perform public.audit(v_family, 'member_left', 'profile', v_uid);
  delete from public.family_members where user_id = v_uid;
end $$;

revoke execute on function public.gen_invite_code() from public, anon, authenticated;
revoke execute on function public.create_family(text, text, text) from public, anon;
revoke execute on function public.create_invite() from public, anon;
revoke execute on function public.revoke_invite(uuid) from public, anon;
revoke execute on function public.accept_invite(text) from public, anon;
revoke execute on function public.leave_family() from public, anon;
grant execute on function public.create_family(text, text, text) to authenticated;
grant execute on function public.create_invite() to authenticated;
grant execute on function public.revoke_invite(uuid) to authenticated;
grant execute on function public.accept_invite(text) to authenticated;
grant execute on function public.leave_family() to authenticated;
grant execute on function public.preview_invite(text) to anon, authenticated;
