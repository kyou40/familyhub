-- DEC-26: photos on Family database items (a photo of the IC, the passport page).
-- Private bucket family-vault, files under <family_id>/<item_id>/<id>.jpg (+ _thumb.jpg).
-- Who can see them follows the item: its owner, or everyone in the family when the item
-- is shared. Only the owner adds or removes them. The app shows them only after the
-- member opens the item's details, which records the opening on shared items.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('family-vault', 'family-vault', false, 8 * 1024 * 1024, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- The item a file belongs to, if the caller may see it (security definer: the storage
-- policies cannot read the item table's rules themselves).
create or replace function public.vault_photo_item(p_name text, p_owner_only boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.family_vault_items i
     where i.id::text = (storage.foldername(p_name))[2]
       and i.family_id::text = (storage.foldername(p_name))[1]
       and i.family_id = public.my_family_id()
       and (i.owner_id = auth.uid() or (not p_owner_only and i.visibility = 'family')))
$$;
revoke execute on function public.vault_photo_item(text, boolean) from public, anon;
grant execute on function public.vault_photo_item(text, boolean) to authenticated;

create policy family_vault_read on storage.objects for select to authenticated
  using (bucket_id = 'family-vault' and public.vault_photo_item(name, false));
create policy family_vault_upload_owner on storage.objects for insert to authenticated
  with check (bucket_id = 'family-vault' and public.vault_photo_item(name, true));
create policy family_vault_delete_owner on storage.objects for delete to authenticated
  using (bucket_id = 'family-vault' and public.vault_photo_item(name, true));
