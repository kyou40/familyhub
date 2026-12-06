-- Final review fixes (plan Task 31): leaving while someone's alert recipient, Find my
-- device history, alerts wider than a reminder's visibility, expired location shares.
begin;
select plan(13);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.create_user('gran');
select tests.login_as('mum');
select public.create_family('Review family', 'color', 'sky');
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select tests.login_as('dad');
select public.accept_invite((select code from inv));
reset role;
delete from inv;
select tests.login_as('mum');
insert into inv select * from public.create_invite();
select tests.login_as('gran');
select public.accept_invite((select code from inv));

-- I4: an alert is never wider than who may see the reminder.
select tests.login_as('dad');
create temp table r on commit drop as
  select (select id from public.create_reminder('{"title":"Physio","starts_at":"2026-12-20T02:00:00Z","visibility":"everyone"}'::jsonb
            || jsonb_build_object('for_user_id', tests.uid('gran')))) as shared;
grant select on r to authenticated;
select tests.login_as('gran');
select public.set_reminder_visibility((select shared from r), 'private');
select is((select alert_scope || ':' || coalesce(alert_user_id::text, '') from public.reminders where id = (select shared from r)),
  'member:' || tests.uid('dad'),
  'Only us narrows an Everyone alert to the person who set it');
select tests.login_as('dad');
select public.update_reminder((select shared from r),
  '{"title":"Physio","starts_at":"2026-12-20T02:00:00Z","alert_scope":"everyone"}'::jsonb, null);
select is((select alert_scope from public.reminders where id = (select shared from r)), 'member',
  'the setter cannot widen the alert of a reminder locked to Only us');
select tests.login_as('mum');
select is((select alert_scope from public.create_reminder('{"title":"My pills","starts_at":"2026-12-20T02:00:00Z","visibility":"private","alert_scope":"everyone"}'::jsonb)),
  'none', 'my own private reminder cannot alert everyone');

-- M3 (graded important): an expired share is unreadable even before the Scheduler removes it.
select tests.login_as('mum');
select public.start_location_share(array[tests.uid('dad')], '1h', 3.1, 101.6, 20);
select tests.login_as('dad');
select is((select count(*) from public.location_shares), 1::bigint, 'a viewer sees a live share');
reset role;
update public.location_shares set expires_at = now() - interval '1 minute' where user_id = tests.uid('mum');
select tests.login_as('dad');
select is((select count(*) from public.location_shares), 0::bigint, 'and not once it has expired');

-- I3: Find my device keeps no history.
select tests.login_as('mum');
select public.register_push('https://push.example/mum-review', 'key', 'auth', 'Phone');
select public.set_device_findable('https://push.example/mum-review', true);
reset role;
insert into public.device_finds (family_id, device_id, owner_id, requested_by, created_at, lat, lng)
select m.family_id, s.id, s.user_id, tests.uid('dad'), now() - age, 3.1, 101.6
  from public.push_subscriptions s join public.family_members m on m.user_id = s.user_id,
       (values (interval '1 minute'), (interval '20 minutes'), (interval '3 days')) a(age)
 where s.endpoint = 'https://push.example/mum-review';
select tests.login_as('dad');
select is((select count(*) from public.device_finds), 1::bigint, 'family members read only the last 15 minutes of finds');
reset role;
select is((select public.prune_device_finds()), 2, 'older finds are deleted');
select tests.login_as('mum');
select public.set_device_findable('https://push.example/mum-review', false);
reset role;
select is((select count(*) from public.device_finds where owner_id = tests.uid('mum')), 0::bigint,
  'switching Find my device off forgets its finds');

-- C1: the alert recipient of a reminder can leave and can delete their account.
select tests.login_as('dad');
select public.create_reminder('{"title":"Buy milk","starts_at":"2026-12-20T02:00:00Z"}'::jsonb
  || jsonb_build_object('for_user_id', tests.uid('mum')));
select tests.login_as('mum');
select public.create_reminder('{"title":"Bins","starts_at":"2026-12-20T02:00:00Z"}'::jsonb
  || jsonb_build_object('for_user_id', tests.uid('gran')));
reset role;
insert into public.device_finds (family_id, device_id, owner_id, lat, lng)
select m.family_id, s.id, s.user_id, 3.1, 101.6
  from public.push_subscriptions s join public.family_members m on m.user_id = s.user_id
 where s.endpoint = 'https://push.example/mum-review';
select tests.login_as('mum');
select lives_ok($$ select public.leave_family() $$, 'a member who alerts others when they miss a reminder can leave');
reset role;
select is((select alert_scope from public.reminders where title = 'Bins'), 'none',
  'reminders that alerted them stay, with no one to alert');
select is((select count(*) from public.device_finds where owner_id = tests.uid('mum')), 0::bigint,
  'the family no longer has the leaver''s device finds');
select lives_ok(format($$ delete from auth.users where id = %L $$, tests.uid('dad')),
  'an alert recipient can delete their account');
select is((select count(*) from public.reminders where title = 'Physio'), 1::bigint,
  'reminders they set for others stay');

select * from finish();
rollback;
