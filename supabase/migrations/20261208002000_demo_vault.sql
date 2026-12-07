-- DEC-58: the demo family can use the Family database, so visitors and judges can try it.
-- Anyone can log in to the demo, so the app warns not to save real details there, and the
-- nightly reset wipes what visitors saved (photos are queued for removal by the existing
-- delete trigger) and puts back three made-up sample items.

-- vault_save, as in 20261207001200_family_vault.sql, without the demo refusal.
create or replace function public.vault_save(
  p_id uuid, p_kind text, p_title text, p_visibility text, p_fields jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_family uuid := public.my_family_id();
  v_secret bytea;
  v_id uuid;
begin
  if v_family is null then perform public.app_error('forbidden', 'not_member'); end if;
  v_secret := extensions.pgp_sym_encrypt(public.vault_clean_fields(p_fields)::text, public.vault_key(),
                                         'cipher-algo=aes256');
  if p_id is null then
    if (select count(*) from public.family_vault_items where family_id = v_family) >= 300 then
      perform public.app_error('conflict', 'too_many_vault_items');
    end if;
    insert into public.family_vault_items (family_id, owner_id, kind, title, visibility, secret)
    values (v_family, auth.uid(), p_kind, btrim(p_title), coalesce(p_visibility, 'private'), v_secret)
    returning id into v_id;
  else
    update public.family_vault_items
       set kind = p_kind, title = btrim(p_title), visibility = coalesce(p_visibility, 'private'),
           secret = v_secret, updated_at = now()
     where id = p_id and family_id = v_family and owner_id = auth.uid()
    returning id into v_id;
    if v_id is null then perform public.app_error('not_found'); end if;
  end if;
  return v_id;
end $$;

-- The reset keeps its name (the nightly cron job calls it); the existing body becomes
-- reset_demo_family_core, and the new reset runs it and then resets the Family database.
alter function public.reset_demo_family() rename to reset_demo_family_core;

create or replace function public.reset_demo_family()
returns void language plpgsql security definer set search_path = '' as $$
declare
  f record;
  v_mum uuid;
  v_dad uuid;
  v_old_claims text := current_setting('request.jwt.claims', true);
begin
  perform public.reset_demo_family_core();
  for f in
    select m.family_id from public.family_members m join public.profiles p on p.id = m.user_id
     group by m.family_id having bool_and(p.is_demo) and count(*) >= 3
  loop
    select (array_agg(user_id order by joined_at))[1], (array_agg(user_id order by joined_at))[2]
      into v_mum, v_dad from public.family_members where family_id = f.family_id;
    delete from public.family_vault_items where family_id = f.family_id;

    perform public.act_as(v_mum);
    perform public.vault_save(null, 'login', 'Home Wi-Fi', 'family',
      '{"website":"Home router","username":"TanFamily_5G","password":"demo-wifi-2026","notes":"Sample item. The demo family is reset every night."}');
    perform public.vault_save(null, 'bank', 'Savings account', 'private',
      '{"issuer":"Demo Bank","name":"Mum Demo","number":"0000 1111 2222","notes":"Sample item: only Mum sees this one."}');
    perform public.act_as(v_dad);
    perform public.vault_save(null, 'passport', 'Kid''s passport', 'family',
      '{"name":"Kid Demo","number":"A00000000","issuer":"Malaysia","expiry":"2030-06-30","notes":"Sample item with made-up details."}');
  end loop;
  perform set_config('request.jwt.claims', coalesce(v_old_claims, ''), true);
  perform set_config('request.jwt.claim.sub', '', true);
end $$;

revoke execute on function public.reset_demo_family_core() from public, anon, authenticated;
revoke execute on function public.reset_demo_family() from public, anon, authenticated;
