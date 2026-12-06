-- DEC-34: database polish from Supabase's performance and security checks.
--
-- 1. Access rules work out "who am I" (auth.uid()) and "which family" (my_family_id())
--    once per query instead of once per row, by wrapping each call in (select ...).
--    my_family_id() runs with its owner's rights, so Postgres cannot inline it: unwrapped,
--    it ran for every row a query looked at. Each rule is re-applied with ALTER POLICY
--    from its own current text, so what it allows is unchanged.
-- 2. Trigger functions cannot be called as API endpoints (they still run as triggers).
-- 3. Deleting a message finds its replies and stars by index, not by reading every row.

do $$
declare
  p record;
  v_using text;
  v_check text;
  v_sql text;
begin
  -- Deparse with fully qualified names, so the rewritten text means the same thing.
  perform set_config('search_path', '', true);
  for p in
    select schemaname, tablename, policyname, qual, with_check
      from pg_policies
     where schemaname in ('public', 'storage', 'realtime')
       and (coalesce(qual, '') || coalesce(with_check, '')) ~ '(auth\.uid\(\)|my_family_id\(\))'
  loop
    v_using := p.qual;
    v_check := p.with_check;
    -- Mark calls already wrapped, wrap the rest, then write both forms the same way.
    v_using := replace(replace(v_using, '( SELECT auth.uid() AS uid)', '#U#'), '( SELECT public.my_family_id() AS my_family_id)', '#F#');
    v_check := replace(replace(v_check, '( SELECT auth.uid() AS uid)', '#U#'), '( SELECT public.my_family_id() AS my_family_id)', '#F#');
    v_using := replace(replace(v_using, 'auth.uid()', '#U#'), 'public.my_family_id()', '#F#');
    v_check := replace(replace(v_check, 'auth.uid()', '#U#'), 'public.my_family_id()', '#F#');
    v_using := replace(replace(v_using, '#U#', '(select auth.uid())'), '#F#', '(select public.my_family_id())');
    v_check := replace(replace(v_check, '#U#', '(select auth.uid())'), '#F#', '(select public.my_family_id())');

    v_sql := format('alter policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
    if v_using is not null then v_sql := v_sql || format(' using (%s)', v_using); end if;
    if v_check is not null then v_sql := v_sql || format(' with check (%s)', v_check); end if;
    execute v_sql;
  end loop;
end $$;

do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prorettype = 'trigger'::regtype
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $$;

create index if not exists chat_messages_reply_to_idx on public.chat_messages (reply_to_id) where reply_to_id is not null;
create index if not exists chat_stars_message_idx on public.chat_stars (message_id);
