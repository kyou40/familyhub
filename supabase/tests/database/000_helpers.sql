-- Test helpers shared by every pgTAP file. This file runs first and does not
-- roll back, so the `tests` schema persists for the files after it.
create extension if not exists pgtap with schema extensions;
create schema if not exists tests;
grant usage on schema tests to authenticated, anon;

create table if not exists tests.users (key text primary key, id uuid not null);
grant select on tests.users to authenticated, anon;

create or replace function tests.create_user(p_key text, p_verified boolean default true)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_n int := (select count(*) from tests.users) + 1;
  v_phone text := '6019' || lpad(((abs(hashtext(p_key)) % 9000000) + 1000000)::text, 7, '0');
begin
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, phone,
                          email_confirmed_at, phone_confirmed_at, raw_user_meta_data, raw_app_meta_data,
                          created_at, updated_at)
  values (v_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
          p_key || '@pgtap.invalid', extensions.crypt('password1', extensions.gen_salt('bf')), v_phone,
          case when p_verified then now() end, case when p_verified then now() end,
          jsonb_build_object('display_name', initcap(p_key), 'consent', true),
          '{"provider":"email","providers":["email"]}'::jsonb, now(), now());
  insert into tests.users (key, id) values (p_key, v_id);
  perform v_n;
  return v_id;
end $$;

create or replace function tests.uid(p_key text) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from tests.users where key = p_key
$$;

create or replace function tests.login_as(p_key text) returns void
language plpgsql set search_path = '' as $$
declare v_id uuid := tests.uid(p_key);
begin
  if v_id is null then raise exception 'unknown test user %', p_key; end if;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_id, 'role', 'authenticated', 'aud', 'authenticated')::text, true);
end $$;

create or replace function tests.logout() returns void
language plpgsql set search_path = '' as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

grant execute on all functions in schema tests to authenticated, anon;

select plan(1);
select pass('test helpers ready');
select * from finish();
