-- Runs last so it covers every migration: SECURITY DEFINER functions in public
-- are callable by anon unless revoked (Postgres grants EXECUTE to PUBLIC).
begin;
select plan(4);

select is(
  (select coalesce(array_agg(p.proname::text order by p.proname), '{}')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
      and p.prorettype <> 'trigger'::regtype
      and has_function_privilege('anon', p.oid, 'EXECUTE')
      -- preview_invite: the join page before login; the others read only auth.uid().
      and p.proname not in ('preview_invite', 'my_family_id', 'is_verified')),
  '{}'::text[],
  'anon can execute no other SECURITY DEFINER function');

select ok(
  not has_function_privilege('authenticated', 'public.display_name_of(uuid)', 'EXECUTE'),
  'display_name_of is internal: signed-in users cannot look up any user by id');

-- Edge Functions use service_role. New hosted projects do not grant it anything by
-- default (the local stack does), so the migrations grant it explicitly.
select is(
  (select coalesce(array_agg(c.relname::text order by c.relname), '{}') from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v')
      and not (has_table_privilege('service_role', c.oid, 'SELECT')
               and (c.relkind = 'v' or has_table_privilege('service_role', c.oid, 'INSERT')))),
  '{}'::text[],
  'service_role can read and write every public table and read every view');
select is(
  (select coalesce(array_agg(p.proname::text order by p.proname), '{}') from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prorettype <> 'trigger'::regtype
      and not has_function_privilege('service_role', p.oid, 'EXECUTE')),
  '{}'::text[],
  'service_role can execute every public function');

select * from finish();
rollback;
