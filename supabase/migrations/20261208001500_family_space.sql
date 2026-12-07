-- DEC-45: the family space, a drop-in voice and video room. Members find each other with
-- Realtime presence and exchange WebRTC offers, answers and network candidates as broadcast
-- messages on the private topic space:<family id>. Only members of that family may listen
-- or send there. Change signals stay on family:<id>, where members can only listen.
create policy fh_space_receive on realtime.messages for select to authenticated
  using (
    realtime.topic() = 'space:' || (select public.my_family_id())::text
    and realtime.messages.extension in ('broadcast', 'presence')
  );

create policy fh_space_send on realtime.messages for insert to authenticated
  with check (
    realtime.topic() = 'space:' || (select public.my_family_id())::text
    and realtime.messages.extension in ('broadcast', 'presence')
  );
