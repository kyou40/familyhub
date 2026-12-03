-- DEC-27: a reminder the whole family can see and that alerts everyone belongs to the
-- whole family, so any member may delete it (changing it stays with its setter and the
-- member it is for).
drop policy if exists reminders_delete on public.reminders;
create policy reminders_delete on public.reminders for delete to authenticated
  using (family_id = public.my_family_id()
         and (for_user_id = auth.uid() or created_by = auth.uid()
              or (visibility = 'everyone' and alert_scope = 'everyone')));
