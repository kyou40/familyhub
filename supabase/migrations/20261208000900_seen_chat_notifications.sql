-- DEC-33: a chat message I have already seen (the chat marked read up to it, on any of my
-- devices) no longer shows as unread in Notifications. Its chat notice, a plain message or
-- a mention, is marked read with the chat. Reminder and event notices are left alone.

create or replace function public.mark_chat_read(p_up_to timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_family uuid := public.my_family_id();
  v_up_to timestamptz;
begin
  if v_family is null then return; end if;
  insert into public.chat_reads (family_id, user_id, last_read_at)
  values (v_family, auth.uid(), least(coalesce(p_up_to, now()), now()))
  on conflict (family_id, user_id)
  do update set last_read_at = greatest(public.chat_reads.last_read_at, excluded.last_read_at)
  returning last_read_at into v_up_to;

  update public.notifications n
     set read_at = now()
   where n.user_id = auth.uid()
     and n.read_at is null
     and n.type in ('chat_message', 'chat_mention')
     and n.dedupe_key in (select 'chat:' || m.id
                            from public.chat_messages m
                           where m.family_id = v_family and m.created_at <= v_up_to);
end $$;

-- Chat notices for messages people have already read before this change.
update public.notifications n
   set read_at = now()
  from public.chat_reads r
  join public.chat_messages m on m.family_id = r.family_id and m.created_at <= r.last_read_at
 where n.user_id = r.user_id
   and n.read_at is null
   and n.type in ('chat_message', 'chat_mention')
   and n.dedupe_key = 'chat:' || m.id;
