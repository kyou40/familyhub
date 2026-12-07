-- Review M7, Family database photos.
--
-- 1. A shared item's photos could be listed and downloaded by any member without opening
--    the item, so the owner never saw that they had been looked at. Members other than
--    the owner now see the photos only for half an hour after opening the item through
--    vault_reveal, which records the opening.
-- 2. Photos stayed in storage when their item went without the app removing them first
--    (its owner left the family or deleted their account, or a removal failed). Storage
--    files cannot be deleted from SQL, so the item's folder is queued here and the
--    cleanup-storage function removes it through the Storage API.

-- 1 ---------------------------------------------------------------------------------------
create table public.vault_openings (
  item_id uuid not null references public.family_vault_items (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  opened_at timestamptz not null default now(),
  primary key (item_id, user_id)
);
create index vault_openings_user_idx on public.vault_openings (user_id);
alter table public.vault_openings enable row level security;
revoke all on public.vault_openings from anon, authenticated;

/** The details of an item I may see. Opening someone else's shared item is recorded on it. */
create or replace function public.vault_reveal(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v public.family_vault_items;
begin
  select * into v from public.family_vault_items
   where id = p_id and family_id = public.my_family_id()
     and (owner_id = auth.uid() or visibility = 'family');
  if not found then perform public.app_error('not_found'); end if;
  if v.owner_id <> auth.uid() then
    update public.family_vault_items set last_opened_by = auth.uid(), last_opened_at = now() where id = p_id;
    insert into public.vault_openings (item_id, user_id) values (p_id, auth.uid())
    on conflict (item_id, user_id) do update set opened_at = now();
  end if;
  return extensions.pgp_sym_decrypt(v.secret, public.vault_key())::jsonb;
end $$;

-- The item a file belongs to, if the caller may see it: its owner, or a member of the
-- family who opened the shared item in the last half hour.
create or replace function public.vault_photo_item(p_name text, p_owner_only boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.family_vault_items i
     where i.id::text = (storage.foldername(p_name))[2]
       and i.family_id::text = (storage.foldername(p_name))[1]
       and i.family_id = public.my_family_id()
       and (i.owner_id = auth.uid()
            or (not p_owner_only and i.visibility = 'family'
                and exists (select 1 from public.vault_openings o
                             where o.item_id = i.id and o.user_id = auth.uid()
                               and o.opened_at > now() - interval '30 minutes'))))
$$;

-- 2 ---------------------------------------------------------------------------------------
create table public.storage_removals (
  id bigint generated always as identity primary key,
  bucket text not null,
  prefix text not null,
  attempts int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.storage_removals enable row level security;
revoke all on public.storage_removals from anon, authenticated;

create or replace function public.tg_vault_item_gone()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.storage_removals (bucket, prefix) values ('family-vault', old.family_id::text || '/' || old.id::text);
  return old;
end $$;
revoke execute on function public.tg_vault_item_gone() from public, anon, authenticated;

create trigger family_vault_items_gone after delete on public.family_vault_items
  for each row execute function public.tg_vault_item_gone();

create or replace function public.call_cleanup_storage()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_secret text;
begin
  if not exists (select 1 from public.storage_removals) then return; end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'cron_secret';
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(
    url := v_url || '/functions/v1/cleanup-storage',
    body := '{}'::jsonb,
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-secret', v_secret),
    timeout_milliseconds := 55000);
end $$;
revoke execute on function public.call_cleanup_storage() from public, anon, authenticated;

select cron.schedule('cleanup-storage', '*/10 * * * *', 'select public.call_cleanup_storage()');
