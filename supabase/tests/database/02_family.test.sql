begin;
select plan(15);

select tests.create_user('mum');
select tests.create_user('dad');
select tests.create_user('kid');
select tests.create_user('gran');
select tests.create_user('late', false);

-- Create
select tests.login_as('mum');
select lives_ok($$ select public.create_family('Tan family', 'color', 'sky') $$, 'verified user creates family');
select throws_ok($$ select public.create_family('Second', 'color', 'sky') $$,
  'P0001', 'conflict:already_member', 'one family per user');

create temp table fam on commit drop as select public.my_family_id() as id;
grant select on fam to authenticated;
create temp table inv on commit drop as select * from public.create_invite();
grant select on inv to authenticated;
select matches((select code from inv), '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$', 'code uses the safe alphabet');
select ok((select expires_at between now() + interval '6 days 23 hours' and now() + interval '7 days 1 minute' from inv),
  'invite expires after 7 days');

-- Join
select tests.login_as('late');
select throws_ok(format($$ select public.accept_invite(%L) $$, (select code from inv)),
  'P0001', 'forbidden:unverified', 'unverified cannot join');
select tests.login_as('dad');
select lives_ok(format($$ select public.accept_invite(lower(%L)) $$, (select code from inv)),
  'code is case-insensitive');
select is((select count(*) from public.family_member_list), 2::bigint, 'both members listed');

select tests.login_as('kid');
select throws_ok(format($$ select public.accept_invite(%L) $$, (select code from inv)),
  'P0001', 'invite_invalid:used', 'second accept of same invite is used');

-- Expired and revoked
select tests.login_as('mum');
create temp table inv2 on commit drop as select * from public.create_invite();
create temp table inv3 on commit drop as select * from public.create_invite();
grant select on inv2, inv3 to authenticated;
select public.revoke_invite((select id from inv3));
select tests.logout();
update public.invites set expires_at = now() - interval '1 minute' where id = (select id from inv2);

select tests.login_as('kid');
select throws_ok(format($$ select public.accept_invite(%L) $$, (select code from inv2)),
  'P0001', 'invite_invalid:expired', 'expired invite rejected');
select throws_ok(format($$ select public.accept_invite(%L) $$, (select code from inv3)),
  'P0001', 'invite_invalid:revoked', 'revoked invite rejected');

-- Only the creator revokes
select tests.login_as('mum');
create temp table inv4 on commit drop as select * from public.create_invite();
grant select on inv4 to authenticated;
select tests.login_as('dad');
select throws_ok(format($$ select public.revoke_invite(%L) $$, (select id from inv4)),
  'P0001', 'forbidden', 'only the creator revokes');

-- Invite limit (2 active now: inv4 and none else valid; create up to 10, then one more)
select tests.login_as('mum');
select throws_ok($$ select public.create_invite() from generate_series(1, 10) $$,
  'P0001', 'conflict:invite_limit', 'at most 10 active invites');

-- Wrong-code rate limit (preview records attempts)
select tests.login_as('gran');
select throws_ok($$ select public.preview_invite('AAAAAAAA') from generate_series(1, 6) $$,
  'P0001', 'rate_limited', '5 wrong codes per hour');

-- Leave; last member deletes the family
select tests.login_as('dad');
select public.leave_family();
select is((select count(*) from public.family_member_list), 0::bigint, 'leaver sees no members');
select tests.login_as('mum');
select public.leave_family();
select tests.logout();
select is((select count(*) from public.families where id = (select id from fam)), 0::bigint,
  'last member leaving deletes the family');

select * from finish();
rollback;
