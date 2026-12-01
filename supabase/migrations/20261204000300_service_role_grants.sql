-- Edge Functions read and write through service_role. New hosted Supabase projects no
-- longer grant it privileges on new public objects by default (the local stack still
-- does), which left quick-add and chat-suggest unable to read anything on the live
-- project. Grant explicitly, now and for objects later migrations create.
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
