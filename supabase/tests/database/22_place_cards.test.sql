begin;
select plan(4);

select tests.create_user('mum');
select tests.login_as('mum');
select public.create_family('Place card family', 'color', 'sky');
insert into public.chat_messages (family_id, body)
values (public.my_family_id(), 'Try Village Park Restaurant, Damansara Utama');

reset role;
create temp table ids on commit drop as
  select f.id as fam, (select id from public.chat_messages where family_id = f.id limit 1) as msg
    from public.families f where f.name = 'Place card family';
grant select on ids to authenticated;
-- DEC-26: the assistant may post a place card.
select lives_ok($$ insert into public.ai_suggestions (family_id, source_message_id, kind, title, details, dedupe_key)
  select fam, msg, 'place', 'Village Park Restaurant', '{"address": "Damansara Utama", "icon": "food"}',
         'place|village park restaurant' from ids $$, 'a place card can be stored');
insert into public.ai_suggestions (family_id, source_message_id, kind, title, details, dedupe_key)
select fam, msg, 'reminder', 'Buy rice', '{}', 'reminder|buy rice|' from ids;

select tests.login_as('mum');
select lives_ok($$ select public.accept_place_suggestion(
  (select id from public.ai_suggestions where kind = 'place' and family_id = (select fam from ids))) $$,
  'saving the place marks its card accepted');
select is((select status from public.ai_suggestions where kind = 'place' and family_id = (select fam from ids)), 'accepted',
  'the card is accepted');
select throws_ok($$ select public.accept_place_suggestion(
  (select id from public.ai_suggestions where kind = 'reminder' and family_id = (select fam from ids))) $$,
  'P0001', 'validation_error:action', 'only place cards are accepted this way');

select * from finish();
rollback;
