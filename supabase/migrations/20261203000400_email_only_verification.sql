-- DEC-20: v0 does not collect a phone number at sign-up (SMS costs money and a
-- Twilio trial only reaches hand-verified numbers). A confirmed email address is
-- enough to create or join a family. profiles.phone and the phone-change trigger
-- stay for the v1 "add a phone number in Settings" feature.
create or replace function public.is_verified()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select email_confirmed_at is not null
    from auth.users where id = auth.uid()), false)
$$;
