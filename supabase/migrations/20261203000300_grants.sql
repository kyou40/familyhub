-- display_name_of is SECURITY DEFINER and was left executable by PUBLIC, so anyone
-- could read any user's display name by id. Only owner-run functions call it.
revoke execute on function public.display_name_of(uuid) from public, anon, authenticated;
