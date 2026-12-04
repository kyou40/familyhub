-- DEC-30, from the owner on 4 December:
-- 1. Chat messages notify by default (FR-093 said off): new accounts start with chat
--    alerts on, and existing members are switched on too. Muting the chat still works.
-- 2. The colour theme belongs to the family (family settings), not to each member.
-- 3. Find my device by account email: family members see the login email of each
--    member, so a device can be found by the account it is signed in with.

-- 1. Chat alerts on.
alter table public.profiles alter column notification_prefs
  set default '{"missed": true, "event": true, "chat": true, "chat_muted": false}'::jsonb;
update public.profiles
   set notification_prefs = jsonb_set(coalesce(notification_prefs, '{}'::jsonb), '{chat}', 'true'::jsonb)
 where coalesce((notification_prefs->>'chat')::boolean, false) = false;

-- 2. One theme per family, starting from the creator's own choice.
alter table public.families
  add column theme text not null default 'blue'
  check (theme in ('blue', 'rose', 'mint', 'lavender', 'peach', 'lemon'));
update public.families f
   set theme = p.theme
  from public.profiles p
 where p.id = f.created_by and p.theme is not null;
grant update (name, avatar_kind, avatar_value, ai_suggestions_enabled, theme) on public.families to authenticated;

-- 3. Each member's login email, for the family only.
create or replace function public.family_member_emails()
returns table (user_id uuid, email text)
language sql stable security definer set search_path = '' as $$
  select m.user_id, u.email::text
    from public.family_members m
    join auth.users u on u.id = m.user_id
   where m.family_id = public.my_family_id()
$$;
revoke execute on function public.family_member_emails() from public, anon;
grant execute on function public.family_member_emails() to authenticated;
