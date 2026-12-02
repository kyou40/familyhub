-- Shared family album (DEC-21). Photos live in the private bucket family-album under
-- <family_id>/<uploader_id>/<photo_id>.jpg (and _thumb.jpg); the app shrinks them first.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('family-album', 'family-album', false, 8 * 1024 * 1024, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy album_read_family on storage.objects for select to authenticated
  using (bucket_id = 'family-album' and (storage.foldername(name))[1] = public.my_family_id()::text);
create policy album_upload_own on storage.objects for insert to authenticated
  with check (bucket_id = 'family-album'
              and (storage.foldername(name))[1] = public.my_family_id()::text
              and (storage.foldername(name))[2] = auth.uid()::text);
create policy album_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'family-album' and (storage.foldername(name))[2] = auth.uid()::text);

create table public.album_photos (
  id uuid primary key,
  family_id uuid not null references public.families (id) on delete cascade,
  uploaded_by uuid,
  path text not null unique,
  thumb_path text not null unique,
  caption text check (caption is null or char_length(caption) between 1 and 200),
  width int not null check (width between 1 and 10000),
  height int not null check (height between 1 and 10000),
  created_at timestamptz not null default now(),
  -- Photos of a member who leaves stay, shown as Former member (like chat messages).
  foreign key (family_id, uploaded_by) references public.family_members (family_id, user_id)
    on delete set null (uploaded_by)
);
create index album_photos_family_created_idx on public.album_photos (family_id, created_at desc);
create trigger album_photos_signal after insert or update or delete on public.album_photos
  for each row execute function public.tg_signal_family();

/** Records a photo the caller has just uploaded (both sizes) in the family album. */
create or replace function public.add_album_photo(
  p_id uuid, p_caption text, p_width int, p_height int)
returns public.album_photos language plpgsql security definer set search_path = '' as $$
declare
  v_family uuid := public.my_family_id();
  v_dir text;
  v public.album_photos;
begin
  if v_family is null then perform public.app_error('forbidden', 'not_member'); end if;
  if (select count(*) from public.album_photos where family_id = v_family) >= 1000 then
    perform public.app_error('conflict', 'album_full');
  end if;
  v_dir := v_family::text || '/' || auth.uid()::text || '/' || p_id::text;
  if not exists (select 1 from storage.objects where bucket_id = 'family-album' and name = v_dir || '.jpg')
     or not exists (select 1 from storage.objects where bucket_id = 'family-album' and name = v_dir || '_thumb.jpg') then
    perform public.app_error('validation_error', 'photo_not_uploaded');
  end if;
  insert into public.album_photos (id, family_id, uploaded_by, path, thumb_path, caption, width, height)
  values (p_id, v_family, auth.uid(), v_dir || '.jpg', v_dir || '_thumb.jpg',
          nullif(btrim(coalesce(p_caption, '')), ''), p_width, p_height)
  returning * into v;
  return v;
end $$;

create or replace function public.set_album_caption(p_id uuid, p_caption text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.album_photos set caption = nullif(btrim(coalesce(p_caption, '')), '')
   where id = p_id and family_id = public.my_family_id() and uploaded_by = auth.uid();
  if not found then perform public.app_error('forbidden'); end if;
end $$;

/** Deletes my photo; returns its two file paths so the app removes them from storage. */
create or replace function public.delete_album_photo(p_id uuid)
returns text[] language plpgsql security definer set search_path = '' as $$
declare
  v public.album_photos;
begin
  delete from public.album_photos
   where id = p_id and family_id = public.my_family_id() and uploaded_by = auth.uid()
  returning * into v;
  if not found then perform public.app_error('forbidden'); end if;
  return array[v.path, v.thumb_path];
end $$;

alter table public.album_photos enable row level security;
revoke all on public.album_photos from anon, authenticated;
create policy album_photos_select_family on public.album_photos for select to authenticated
  using (family_id = public.my_family_id());
grant select on public.album_photos to authenticated;
grant all on public.album_photos to service_role;

revoke execute on function public.add_album_photo(uuid, text, int, int) from public, anon;
revoke execute on function public.set_album_caption(uuid, text) from public, anon;
revoke execute on function public.delete_album_photo(uuid) from public, anon;
grant execute on function public.add_album_photo(uuid, text, int, int) to authenticated;
grant execute on function public.set_album_caption(uuid, text) to authenticated;
grant execute on function public.delete_album_photo(uuid) to authenticated;
