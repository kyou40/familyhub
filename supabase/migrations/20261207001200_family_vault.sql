-- DEC-25: the Family database. Members keep documents and logins here (IC, passport,
-- bank account, website login, other notes). Each item is "Only me" (the default) or
-- shared with the whole family; only its owner changes or removes it.
--
-- The details are encrypted in the database (pgcrypto, AES-256) with a key created here
-- inside Supabase Vault, so it never leaves the database and is in no file or setting.
-- Clients can list titles but can never read the encrypted column; details come back
-- only through vault_reveal, which checks who is asking and records who opened a shared
-- item. Nothing here is ever sent to the AI service. Demo accounts cannot save items,
-- because anyone can log in to the demo family.

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'family_vault_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'base64'), 'family_vault_key',
                                'FamilyHub: encrypts the Family database (DEC-25)');
  end if;
end $$;

create table public.family_vault_items (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  owner_id uuid not null,
  kind text not null check (kind in ('ic', 'passport', 'bank', 'login', 'other')),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  visibility text not null default 'private' check (visibility in ('private', 'family')),
  secret bytea not null,
  last_opened_by uuid,
  last_opened_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A member who leaves takes their items with them.
  foreign key (family_id, owner_id) references public.family_members (family_id, user_id) on delete cascade
);
create index family_vault_items_family_idx on public.family_vault_items (family_id, title);
create trigger family_vault_items_signal after insert or update or delete on public.family_vault_items
  for each row execute function public.tg_signal_family();

alter table public.family_vault_items enable row level security;
revoke all on public.family_vault_items from anon, authenticated;
create policy family_vault_items_select on public.family_vault_items for select to authenticated
  using (family_id = public.my_family_id() and (owner_id = auth.uid() or visibility = 'family'));
-- Every column except the encrypted one.
grant select (id, family_id, owner_id, kind, title, visibility, last_opened_by, last_opened_at, created_at, updated_at)
  on public.family_vault_items to authenticated;
grant all on public.family_vault_items to service_role;

-- Internal: the key, readable only by the functions below.
create or replace function public.vault_key()
returns text language sql stable security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'family_vault_key'
$$;

-- The details as a flat object of short texts, with only the known fields.
create or replace function public.vault_clean_fields(p_fields jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  v_out jsonb := '{}'::jsonb;
  v_key text;
  v_text text;
  v_max int;
begin
  if p_fields is null or jsonb_typeof(p_fields) <> 'object' then
    perform public.app_error('validation_error', 'vault_fields');
  end if;
  for v_key in select k from jsonb_object_keys(p_fields) as k loop
    if not (v_key = any (array['name', 'number', 'issuer', 'expiry', 'website', 'username', 'password', 'notes'])) then
      perform public.app_error('validation_error', 'vault_fields');
    end if;
    if jsonb_typeof(p_fields -> v_key) = 'null' then continue; end if;
    if jsonb_typeof(p_fields -> v_key) <> 'string' then
      perform public.app_error('validation_error', 'vault_fields');
    end if;
    v_text := p_fields ->> v_key;
    v_max := 300;
    if v_key = 'notes' then v_max := 2000; end if;
    if char_length(v_text) > v_max then
      perform public.app_error('validation_error', 'vault_fields');
    end if;
    if btrim(v_text) <> '' then
      v_out := v_out || jsonb_build_object(v_key, v_text);
    end if;
  end loop;
  return v_out;
end $$;

/** Adds an item (p_id null) or changes one of mine; returns its id. */
create or replace function public.vault_save(
  p_id uuid, p_kind text, p_title text, p_visibility text, p_fields jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_family uuid := public.my_family_id();
  v_secret bytea;
  v_id uuid;
begin
  if v_family is null then perform public.app_error('forbidden', 'not_member'); end if;
  if exists (select 1 from public.profiles where id = auth.uid() and is_demo) then
    perform public.app_error('forbidden', 'demo_vault');
  end if;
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
  end if;
  return extensions.pgp_sym_decrypt(v.secret, public.vault_key())::jsonb;
end $$;

create or replace function public.vault_delete(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.family_vault_items
   where id = p_id and family_id = public.my_family_id() and owner_id = auth.uid();
  if not found then perform public.app_error('not_found'); end if;
end $$;

revoke execute on function public.vault_key() from public, anon, authenticated;
revoke execute on function public.vault_save(uuid, text, text, text, jsonb) from public, anon;
revoke execute on function public.vault_reveal(uuid) from public, anon;
revoke execute on function public.vault_delete(uuid) from public, anon;
grant execute on function public.vault_save(uuid, text, text, text, jsonb) to authenticated;
grant execute on function public.vault_reveal(uuid) to authenticated;
grant execute on function public.vault_delete(uuid) to authenticated;
