-- DEC-47: the uploader rotates or crops an album photo. The app uploads the edited full
-- image and thumbnail under a new id in their own folder (same layout as add_album_photo),
-- then this points the photo at them and returns the old two files for the app to remove.
-- The photo keeps its id, caption, folder and date.

create or replace function public.replace_album_photo(p_id uuid, p_new uuid, p_width int, p_height int)
returns text[] language plpgsql security definer set search_path = '' as $$
declare
  v_family uuid := public.my_family_id();
  v_dir text;
  v_old public.album_photos;
begin
  select * into v_old from public.album_photos
   where id = p_id and family_id = v_family and uploaded_by = auth.uid()
   for update;
  if not found then perform public.app_error('forbidden'); end if;
  if p_width is null or p_height is null or p_width < 1 or p_height < 1
     or p_width > 10000 or p_height > 10000 then
    perform public.app_error('validation_error', 'size');
  end if;
  v_dir := v_family::text || '/' || auth.uid()::text || '/' || p_new::text;
  if not exists (select 1 from storage.objects where bucket_id = 'family-album' and name = v_dir || '.jpg')
     or not exists (select 1 from storage.objects where bucket_id = 'family-album' and name = v_dir || '_thumb.jpg') then
    perform public.app_error('validation_error', 'photo_not_uploaded');
  end if;
  update public.album_photos
     set path = v_dir || '.jpg', thumb_path = v_dir || '_thumb.jpg', width = p_width, height = p_height
   where id = p_id;
  return array[v_old.path, v_old.thumb_path];
end $$;

revoke execute on function public.replace_album_photo(uuid, uuid, int, int) from public, anon;
grant execute on function public.replace_album_photo(uuid, uuid, int, int) to authenticated, service_role;
