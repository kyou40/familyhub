-- DEC-25: saved places on a shared family map ("location stations": home, school,
-- Grandma's, the clinic). Any member adds, renames, moves or removes a place; every
-- member sees them. A place is a fixed point the family chose, not anyone's live position.

create table public.family_places (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  icon text not null default 'pin' check (icon in ('pin', 'home', 'school', 'work', 'shop', 'food', 'health', 'heart')),
  note text check (note is null or char_length(note) between 1 and 200),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  address text check (address is null or char_length(address) between 1 and 200),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (family_id, created_by) references public.family_members (family_id, user_id)
    on delete set null (created_by)
);
create index family_places_family_idx on public.family_places (family_id, name);
create trigger family_places_signal after insert or update or delete on public.family_places
  for each row execute function public.tg_signal_family();

/** Adds a place (p_id null) or changes one; returns it. */
create or replace function public.save_place(
  p_id uuid, p_name text, p_icon text, p_note text, p_lat double precision, p_lng double precision, p_address text)
returns public.family_places language plpgsql security definer set search_path = '' as $$
declare
  v_family uuid := public.my_family_id();
  v public.family_places;
begin
  if v_family is null then perform public.app_error('forbidden', 'not_member'); end if;
  if p_id is null then
    if (select count(*) from public.family_places where family_id = v_family) >= 100 then
      perform public.app_error('conflict', 'too_many_places');
    end if;
    insert into public.family_places (family_id, name, icon, note, lat, lng, address, created_by)
    values (v_family, btrim(p_name), coalesce(p_icon, 'pin'), nullif(btrim(p_note), ''), p_lat, p_lng,
            nullif(left(btrim(p_address), 200), ''), auth.uid())
    returning * into v;
  else
    update public.family_places
       set name = btrim(p_name), icon = coalesce(p_icon, 'pin'), note = nullif(btrim(p_note), ''),
           lat = p_lat, lng = p_lng, address = nullif(left(btrim(p_address), 200), ''), updated_at = now()
     where id = p_id and family_id = v_family
    returning * into v;
    if not found then perform public.app_error('not_found'); end if;
  end if;
  return v;
end $$;

create or replace function public.delete_place(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.family_places where id = p_id and family_id = public.my_family_id();
  if not found then perform public.app_error('not_found'); end if;
end $$;

alter table public.family_places enable row level security;
revoke all on public.family_places from anon, authenticated;
create policy family_places_select_family on public.family_places for select to authenticated
  using (family_id = public.my_family_id());
grant select on public.family_places to authenticated;
grant all on public.family_places to service_role;

revoke execute on function public.save_place(uuid, text, text, text, double precision, double precision, text) from public, anon;
revoke execute on function public.delete_place(uuid) from public, anon;
grant execute on function public.save_place(uuid, text, text, text, double precision, double precision, text) to authenticated;
grant execute on function public.delete_place(uuid) to authenticated;
