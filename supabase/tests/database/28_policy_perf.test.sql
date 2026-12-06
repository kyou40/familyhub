begin;
select plan(6);

-- DEC-34: access rules work out "who am I" and "which family" once per query, not once
-- per row: every auth.uid() and my_family_id() in a policy sits inside (select ...).
create temp table pol on commit drop as
  select schemaname || '.' || tablename || '.' || policyname as name,
         coalesce(qual, '') || ' ' || coalesce(with_check, '') as expr
    from pg_policies where schemaname in ('public', 'storage', 'realtime');

-- How often a call appears, and how often it appears inside (select ...).
create function pg_temp.hits(t text, x text) returns int language sql immutable
  as $$ select (length(t) - length(replace(t, x, ''))) / length(x) $$;

select is(
  (select coalesce(string_agg(name, ', '), '') from pol
    where pg_temp.hits(expr, 'auth.uid()') <> pg_temp.hits(expr, 'SELECT auth.uid()')),
  '', 'no policy calls auth.uid() once per row');
select is(
  (select coalesce(string_agg(name, ', '), '') from pol
    where pg_temp.hits(expr, 'my_family_id()') <> pg_temp.hits(expr, 'SELECT my_family_id()')),
  '', 'no policy calls my_family_id() once per row');
select ok((select count(*) from pol) > 40, 'the policies are all still there');

-- Trigger functions run as triggers only, never as API calls.
select is(
  (select coalesce(string_agg(p.proname, ', '), '')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prorettype = 'trigger'::regtype
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))),
  '', 'no trigger function can be called from the API');

-- Deleting a message finds its replies and stars by index.
select ok(exists (select 1 from pg_indexes where tablename = 'chat_messages' and indexdef like '%(reply_to_id)%'),
  'replies are indexed by the message they answer');
select ok(exists (select 1 from pg_indexes where tablename = 'chat_stars' and indexdef like '%(message_id)%'),
  'stars are indexed by message');

select * from finish();
rollback;
