-- DEC-45: only members of the family may listen and send on its space topic.
begin;
select plan(6);

select tests.create_user('mum');
select tests.create_user('stranger');
select tests.login_as('mum');
select public.create_family('Space family', 'color', 'sky');
create temp table fam on commit drop as select public.my_family_id() as id;
grant select on fam to authenticated;
select tests.login_as('stranger');
select public.create_family('Other family', 'color', 'sky');

create function pg_temp.send(topic text, ext text) returns void language plpgsql as $$
begin
  perform set_config('realtime.topic', topic, true);
  insert into realtime.messages (topic, extension, event, payload, private)
    values (topic, ext, 'signal', '{}'::jsonb, true);
end $$;
grant execute on function pg_temp.send(text, text) to authenticated;

select tests.login_as('mum');
select lives_ok(format($$ select pg_temp.send('space:%s', 'broadcast') $$, (select id from fam)),
  'a member sends a broadcast in their family space');
select lives_ok(format($$ select pg_temp.send('space:%s', 'presence') $$, (select id from fam)),
  'a member joins their family space (presence)');
select throws_ok($$ select pg_temp.send('family:' || public.my_family_id()::text, 'broadcast') $$,
  '42501', null, 'members still cannot send change signals on family:<id>');

select set_config('realtime.topic', 'space:' || (select id from fam)::text, true);
select ok((select count(*) from realtime.messages where topic = 'space:' || (select id from fam)::text) >= 2,
  'a member receives messages in their family space');

select tests.login_as('stranger');
select throws_ok(format($$ select pg_temp.send('space:%s', 'broadcast') $$, (select id from fam)),
  '42501', null, 'another family cannot send into the space');
select set_config('realtime.topic', 'space:' || (select id from fam)::text, true);
select is((select count(*)::int from realtime.messages where topic = 'space:' || (select id from fam)::text), 0,
  'another family cannot listen to the space');

select * from finish();
rollback;
