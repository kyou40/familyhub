# FamilyHub

One Family. One Place. Everything Organised.

FamilyHub is a private web app for one family. The family chat is the home page (text, voice notes, photos, videos and @mentions); around it sit shared reminders as sticky notes, a shared calendar with AI quick-add, opt-in time-limited location sharing with a map of the family's saved places, a shared photo album, an encrypted Family database for documents and logins, and Find my device for the family's phones and laptops. An AI assistant turns everyday chat (English, Malay or Chinese) into suggested reminders and events, and answers when someone writes @AI, including questions about the family's plans. Nothing is saved without a tap.

**Live link:** https://kyou40.github.io/familyhub/

**Try it:** the login page has a **Demo login** for a ready-made family (Mum, Dad, Kid) with sample chat, reminders and events. It holds only made-up data, is reset every night, and its logins are restored every hour. New accounts need the owner's registration code or a family invite code.

This is v0, built between 1 and 7 December 2026. The specification is in [docs/spec](docs/spec) and the build plan in [docs/superpowers/plans](docs/superpowers/plans).

## What is inside

| Part | Technology |
| --- | --- |
| Web app | React 18, TypeScript, Vite, Tailwind, TanStack Query, React Router; installable PWA with Web Push (GitHub Pages) |
| Backend | Supabase: Postgres with row-level security on every table, Auth (email, CAPTCHA), Realtime, Edge Functions (Deno), pg_cron, pg_net, Vault |
| AI | ILMU (`ilmu-mini-v3.3`), called only from Edge Functions; every reply is validated on the server |
| Maps | OpenStreetMap through Leaflet |

Edge Functions: `signup` (registration-code gate), `quick-add`, `chat-suggest`, `ai-reply` (@AI in the chat), `translate`, `transcribe` (voice to text), `find-device` (ring and locate) and `send-reminders` (the Scheduler, every minute).

## Run it locally

You need Node 20 or later, Docker and the Supabase CLI 3.

1. `npm install`
2. `supabase start`, then `supabase db reset` (migrations plus the local seed in `supabase/seed.sql`).
3. `cp .env.example .env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from `supabase status`. Leave `VITE_TURNSTILE_SITE_KEY` empty locally.
4. `cp supabase/functions/.env.example supabase/functions/.env.local` and fill it in. With `AI_FAKE=1` no AI key is needed. `CRON_SECRET` must match the `cron_secret` value in `supabase/seed.sql`.
5. `supabase functions serve --env-file supabase/functions/.env.local`
6. `npm run dev` and open http://localhost:5173/familyhub/ (emails arrive in Mailpit at http://127.0.0.1:54324).
7. Optional demo family: `SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_SERVICE_ROLE_KEY=<from supabase status> DEMO_PASSWORD=<the seed's demo_password> npx tsx scripts/create-demo-users.ts`, then set `VITE_DEMO_MODE=true` and `VITE_DEMO_PASSWORD` in `.env.local`.

## Tests

| Command | What it checks |
| --- | --- |
| `npm test` | Unit and component tests (Vitest) |
| `supabase test db` | Database tests (pgTAP), including the row-level security matrix |
| `npm run test:e2e` | End-to-end journeys (Playwright) on the local stack; run the functions with `AI_FAKE=1` |
| `ILMU_API_KEY=… npx tsx tests/ai/run-eval.ts` | The 102-case AI evaluation against ILMU, including a harder English, Malay and Chinese set ([results](docs/ai-eval-results.md)) |

## Deploy

- The web app deploys to GitHub Pages on every push to `main` (`.github/workflows/deploy.yml`), built with the repository variables below.
- Database: `supabase db push --remote`. Functions: `supabase functions deploy <name>`.
- Auth settings: never push the base config directly (it holds local-only test values). Load the hosted credentials into the shell, then `node scripts/hosted-config.mjs <dir>` and `supabase config push --workdir <dir> --remote=<project ref>`.

## Configuration

No secret is ever committed: `.env` files are git-ignored and the examples list names only. Browser variables (`VITE_*`) are public by nature and protected by row-level security.

| Variable | Where it is set | Secret |
| --- | --- | --- |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | `.env.local`; GitHub repository variables | No |
| `VITE_VAPID_PUBLIC_KEY` | `.env.local`; repository variable | No |
| `VITE_TURNSTILE_SITE_KEY` | Repository variable | No |
| `VITE_DEMO_MODE`, `VITE_DEMO_PASSWORD` | Repository variables (v0 only; the password is public by design) | No |
| `REGISTRATION_CODE`, `ILMU_API_KEY`, `CRON_SECRET`, `VAPID_KEYS_JSON` | Function secrets (`supabase secrets set`) | Yes |
| `APP_URL`, `VAPID_SUBJECT` | Function secrets | No |
| `project_url`, `cron_secret`, `demo_password` | Supabase Vault (used by pg_cron and the chat trigger) | `cron_secret` yes |
| `family_vault_key` | Supabase Vault, created by migration `20261207001200` inside the database; it never leaves it | Yes |
| SMTP password, Turnstile secret | Supabase Auth settings | Yes |

The full table, with what reads each value, is section H.6 of [the spec](docs/spec/spec-part-2-g-n.md).

## Project notes

- [AI evaluation results](docs/ai-eval-results.md)
- [Tester feedback](docs/notes/tester-feedback.md)
- [Acceptance run](docs/acceptance-run.md)
- [Auth spike](docs/notes/auth-spike.md)
