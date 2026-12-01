-- FR-075: while the family switch is off, no message is sent to the AI service.
-- Messages written while it was off must not reach it later either, as context of
-- a check after switching back on. Switching on records the moment; chat-suggest
-- only sends messages written after it. Not client-writable (column grants).
alter table public.families add column ai_enabled_since timestamptz not null default now();

create or replace function public.tg_families_ai_switch()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.ai_suggestions_enabled and not old.ai_suggestions_enabled then
    new.ai_enabled_since := now();
    new.ai_checked_until := now();
  end if;
  return new;
end $$;

create trigger families_ai_switch before update of ai_suggestions_enabled on public.families
  for each row execute function public.tg_families_ai_switch();
