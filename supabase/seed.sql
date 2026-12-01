-- Local-only seed (supabase db reset). These values are for the local stack only;
-- the hosted project gets its own random secret through `supabase secrets set` and Vault.
select vault.create_secret('http://kong:8000', 'project_url');
select vault.create_secret('local-cron-secret-not-for-production', 'cron_secret');
select vault.create_secret('FamilyDemo2026', 'demo_password');
