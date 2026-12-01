# FamilyHub: Full Specification, Part 2

This is Part 2 of the specification: the technical design and delivery plan (sections G to N) and a consistency review. Part 1, in the previous tab, covers the product, requirements and interface (sections A to F).

## G. Data Architecture

### G.1 Main Entities

| Entity | Purpose |
| --- | --- |
| profiles | Personal settings of a signed-in person |
| families | The shared workspace, with its name and avatar |
| family\_members | Which person belongs to which family |
| invites | Time-limited, single-use codes for joining |
| chat\_messages | Chat messages, pinned messages and system lines |
| chat\_reads | Where each member has read up to in the chat |
| ai\_suggestions | Suggestion cards created from chat messages |
| ai\_usage | Counts of AI calls, for the daily caps |
| reminders | Reminders |
| reminder\_logs | Occurrences of reminders with their status |
| events | Calendar entries |
| event\_participants | Who an event is for |
| notifications | In-app notification records |
| push\_subscriptions | Browser devices registered for Web Push |
| delivery\_log | Delivery attempts for push |
| location\_shares | The latest shared position of a member |
| location\_viewers | Who may see a member's location |
| audit\_log | Record of sensitive actions |

### G.2 Attributes, Keys and Constraints

All identifiers are uuid unless stated. All timestamps are timestamptz in UTC. Text lengths are character counts.

**Identity and family**

| Entity | Attributes | Keys, relationships and delete behaviour |
| --- | --- | --- |
| profiles | id; display\_name text 2-50; avatar\_color text (8 values); time\_zone text default Asia/Kuala\_Lumpur; language text default en; text\_size text (normal, large, xlarge); notification\_prefs jsonb; quiet\_hours jsonb null; show\_med\_titles\_in\_push boolean default false; hide\_ai\_cards boolean default false; ai\_events\_without\_asking boolean default false; phone text (unique); consent\_at; med\_notice\_ack\_at null; is\_demo boolean default false; created\_at | PK id; id references the auth account and is deleted with it |
| families | id; name text 2-60; avatar\_kind text (color, emoji); avatar\_value text; created\_by null; ai\_suggestions\_enabled boolean default true; ai\_checked\_until null (time of the last chat message the AI has checked); created\_at | PK id; created\_by references profiles (set null) |
| family\_members | family\_id; user\_id; joined\_at | PK (family\_id, user\_id); unique user\_id (one family per user, A-03); both references cascade |
| invites | id; family\_id; code text 8 characters; created\_by null; expires\_at; used\_by null; used\_at null; revoked\_at null | PK id; unique code; family\_id cascades; person columns set null |
| audit\_log | id bigint; family\_id null; actor\_id null; action text; target\_type text; target\_id null; details jsonb; created\_at | PK id; references set null; not readable by clients |

**Chat and AI**

| Entity | Attributes | Keys, relationships and delete behaviour |
| --- | --- | --- |
| chat\_messages | id; family\_id; author\_id null; kind text (message, system); body text 1-1000 (null once deleted); pinned boolean default false; pinned\_at null; created\_at; deleted\_at null | PK id; family\_id cascades; author set null; at most 3 pinned per family (trigger); index (family\_id, created\_at desc) |
| chat\_reads | family\_id; user\_id; last\_read\_at | PK (family\_id, user\_id); both cascade |
| ai\_suggestions | id; family\_id; source\_message\_id; kind text (event, reminder); title text 1-120; details jsonb (date, time, person); dedupe\_key text (kind, normalised title and date); status text (open, accepted, dismissed); acted\_by null; acted\_at null; created\_at | PK id; family\_id and source\_message\_id cascade; unique (family\_id, dedupe\_key) prevents repeats (FR-073) |
| ai\_usage | id; family\_id; user\_id null; kind text (quick\_add, chat\_check); created\_at | PK id; family\_id cascades; counted per day for the caps |

**Reminders and calendar**

| Entity | Attributes | Keys, relationships and delete behaviour |
| --- | --- | --- |
| reminders | id; family\_id; created\_by null; for\_user\_id; title text 1-120; note text 0-300; category text (medication, appointment, other); starts\_at; time\_zone text (IANA name of the time zone of the person it is for, updated when they change it, AC-9.3); repeat\_rule jsonb null (type daily; weekly with days 0 to 6; monthly; yearly; or interval with every\_days 2 to 30); end\_date null; visibility text (private, everyone); visibility\_locked boolean default false; alert\_scope text (none, member, everyone); alert\_user\_id null; created\_at; updated\_at | PK id; family\_id cascades; person columns must be family members |
| reminder\_logs | id; reminder\_id; scheduled\_for; status text (pending, done, skipped, missed); acted\_by null; acted\_at null; late boolean default false; created\_at | PK id; reminder\_id cascades; unique (reminder\_id, scheduled\_for) prevents duplicate occurrences |
| events | id; family\_id; title text 1-120; description text 0-1000; place text 0-120; all\_day boolean; starts\_at null; ends\_at null; start\_date null; end\_date null; category text (medical, family, work\_school, birthday, other); repeat text (none, weekly, monthly, yearly); reminder\_minutes int null (15, 60, 1440); everyone boolean default true; time\_zone text (the creator's time zone at creation, used to repeat timed events); source text (manual, ai\_quick\_add, ai\_suggestion); created\_by null; created\_at; updated\_at | PK id; family\_id cascades; check: end after start |
| event\_participants | event\_id; user\_id | PK (event\_id, user\_id); cascade |

**Notifications and location**

| Entity | Attributes | Keys, relationships and delete behaviour |
| --- | --- | --- |
| notifications | id; user\_id; type text (reminder\_due, reminder\_missed, chat\_message, event\_reminder); title; body; target\_url; dedupe\_key text; push\_status text (pending, sent, skipped, failed) default pending; push\_attempts int default 0; next\_push\_at null; created\_at; read\_at null | PK id; unique (user\_id, dedupe\_key) prevents duplicates; user\_id cascades |
| push\_subscriptions | id; user\_id; endpoint text; p256dh text; auth text; device\_label text; created\_at; last\_success\_at null | PK id; unique endpoint; at most 5 per user; cascade |
| delivery\_log | id bigint; notification\_id; channel text (push); status text (sent, failed, skipped); attempt int; error text null; created\_at | PK id; notification\_id cascades; not readable by clients |
| location\_shares | user\_id; lat double precision; lng double precision; accuracy\_m real; updated\_at; expires\_at null (null means until stopped) | PK user\_id (one row per sharer); cascade; check lat -90 to 90 and lng -180 to 180 |
| location\_viewers | owner\_id; viewer\_id | PK (owner\_id, viewer\_id); cascade; viewer must be in the same family |

### G.3 Entity-Relationship Diagram and Constraints

```mermaid
erDiagram
  FAMILIES ||--o{ FAMILY_MEMBERS : has
  PROFILES ||--o| FAMILY_MEMBERS : joins
  FAMILIES ||--o{ INVITES : issues
  FAMILIES ||--o{ CHAT_MESSAGES : holds
  CHAT_MESSAGES ||--o{ AI_SUGGESTIONS : prompts
  PROFILES ||--o{ CHAT_READS : tracks
  FAMILIES ||--o{ REMINDERS : contains
  REMINDERS ||--o{ REMINDER_LOGS : produces
  FAMILIES ||--o{ EVENTS : schedules
  EVENTS ||--o{ EVENT_PARTICIPANTS : includes
  PROFILES ||--o{ NOTIFICATIONS : receives
  NOTIFICATIONS ||--o{ DELIVERY_LOG : attempts
  PROFILES ||--o{ PUSH_SUBSCRIPTIONS : registers
  PROFILES ||--o| LOCATION_SHARES : shares
  PROFILES ||--o{ LOCATION_VIEWERS : allows
```

1. Every table has a primary key, and every foreign key declares its delete behaviour as listed in G.2.
2. Text lengths, enumerations, numeric ranges and cross-field rules are database CHECK constraints that mirror the validation in the interface.
3. All timestamps are stored in UTC. All-day events and dates without a time use date columns.
4. Every family-scoped table carries family\_id, or reaches it through its parent, so row-level security can isolate families.
5. Row-level security is enabled on every table and the default is deny.
6. Rules SQL constraints cannot express (at most 3 pinned items, 20 members, 10 active invites, one family per user, the reminder visibility lock, viewers in the same family, the AI caps) are enforced by triggers or database functions.
7. Names, titles and messages are stored as plain text and escaped on output.
8. Deletes are permanent. Deleting a chat message clears its body and sets deleted\_at.

### G.4 Data Ownership and Access Rules

| Data | Owner | Who can read | Who can write |
| --- | --- | --- | --- |
| Profile | The member | The member; family members see name and avatar only | The member |
| Family and membership | The family | Members | Any member (name, avatar, invites); a member leaves on their own |
| Invites | Its creator | Members of the family | Any member creates; the creator revokes; the join function validates codes |
| Chat messages | Author | All members | The author (delete); any member (pin or unpin); server functions (system lines) |
| AI suggestions | The family | All members | Server functions create; any member accepts or dismisses through functions |
| Reminders and logs | The person who set them | The person it is for, the creator and the alert recipient; every member when set to Everyone | The person it is for (Done, Skip); the creator and the person it is for (edit, visibility); the Scheduler creates logs |
| Events | Creator | All members | Any member creates; the creator edits and deletes; a server function creates quick-add events |
| Notifications and push subscriptions | The recipient | The recipient only | The recipient (read state, subscriptions); server functions create notifications |
| Location shares | The sharer | The sharer and listed viewers | The sharer; the Scheduler deletes expired shares |
| Audit log, delivery log, AI usage | System | No client access | Server functions only |

### G.5 Data Lifecycle and Deletion

| Data | Retention | Deleted when |
| --- | --- | --- |
| Account and profile | Until deleted | The member deletes the account (FR-009) |
| Family data | Life of the family | The last member leaves (FR-019) |
| Chat messages | 12 months | Nightly clean-up; the author deletes a message (its text is cleared at once) |
| AI suggestion cards | 30 days | Nightly clean-up |
| Reminders | Until deleted; a ticked reminder that does not repeat is deleted 30 days after it is ticked | The creator or the person it is for deletes them; a leaving member's reminders (C.4 rule 2) |
| Reminder logs | 12 months | Nightly clean-up; the reminder is deleted |
| Events | Until deleted | The creator deletes them; the family is deleted |
| Notifications | 30 days | Nightly clean-up |
| Location share | While sharing | Stop, expiry, logout, leaving the family or account deletion |
| Audit log | 12 months | Nightly clean-up |
| Delivery log and AI usage | 30 days | Nightly clean-up |
| Invites | Until 30 days after expiry or use | Nightly clean-up |

## H. System Architecture and Technology Stack

### H.1 Architecture Style

A single-page application, installable as a PWA, talks directly to a managed backend platform (Supabase) that provides the database, authentication, row-level security, live updates and scheduled functions. There is no custom application server in v0. Rules that must not live in the browser (accepting an invite, creating occurrences, detecting missed reminders, sending notifications, calling the AI service) run as database functions or Edge Functions.

### H.2 High-Level Architecture

```mermaid
flowchart LR
  subgraph Client
    PWA[React PWA and service worker]
  end
  subgraph Supabase
    Auth[Auth]
    DB[(PostgreSQL with row-level security)]
    RT[Realtime]
    Fn[Edge Functions]
    Cron[pg_cron every minute]
  end
  PWA -->|HTTPS and JWT| Auth
  PWA -->|REST and RPC| DB
  DB --> RT
  RT -->|WebSocket| PWA
  DB -->|trigger on chat message| Fn
  PWA -->|quick-add sentence| Fn
  Cron --> Fn
  Fn --> DB
  Fn -->|text and date| AI[AI service]
  Fn -->|Web Push| Push[Browser push services]
  Auth -->|SMTP| Mail[Resend]
  Push --> PWA
  PWA -->|Map tiles| OSM[OpenStreetMap]
```

### H.3 Technology Stack

| Layer | Choice | Why it fits this product |
| --- | --- | --- |
| Frontend framework and routing | React 18, TypeScript, Vite, React Router | The component model suits a live chat; TypeScript catches errors early; Vite builds fast, and a logged-in app needs no server rendering |
| UI and styling | Tailwind CSS with shadcn/ui | Accessible component primitives and quick theming for large text mode and contrast tokens |
| Server state and live updates | TanStack Query with Supabase Realtime subscriptions | Caching, paged chat history and live updates with little code |
| Forms and validation | React Hook Form with Zod | One schema per form, mirrored by database CHECK constraints |
| Calendar and dates | FullCalendar (month, week and list views), date-fns and date-fns-tz | The list view gives the agenda directly; reliable time zone and recurrence arithmetic |
| Maps | Leaflet with OpenStreetMap tiles | Free and keyless; enough for pins and accuracy circles; attribution required |
| Backend platform | Supabase: PostgreSQL, row-level security, Realtime, Edge Functions, pg\_cron | Replaces a custom API server; privacy rules live in the database; chat, scheduling and functions in one place |
| Authentication | Supabase Auth: email address with a password, verified by an email link (no phone number in v0, DEC-20) | Verified email, password reset, rate limiting and secure hashing without writing them |
| AI service | ILMU API (YTL AI Labs, key provided by the organiser), called only from Edge Functions through its OpenAI-compatible endpoint (https://api.ilmu.ai/v1) with the model ilmu-mini-v3.3, asking for JSON output | One narrow job: turn text into a suggested item; the key never reaches the browser; every field is validated |
| Push notifications | Web Push (VAPID) with a service worker; web-push library inside an Edge Function | Works without a native app and is standards based |
| Email | Resend (free tier) as the custom SMTP provider for Auth emails; Resend needs a verified sending domain, otherwise Gmail SMTP with an app password is the fallback | The platform's built-in email sender only reaches project team members and has small limits, so a dedicated provider is configured |
| SMS codes (v1) | Not used in v0 (DEC-20). The v1 phone feature will use an SMS provider (for example Twilio) configured in Supabase Auth, with rate limits and a CAPTCHA | Each message costs money and a trial account only reaches hand-verified numbers |
| Installable app | vite-plugin-pwa | Manifest, service worker and an offline shell |
| Internationalisation | react-i18next | Ready for English, Bahasa Malaysia and Chinese |
| Hosting | GitHub Pages (free for a public repository), deployed by a GitHub Actions workflow, for the static app, with the Vite base path set to the repository name and client-side routes served through a 404.html fallback; Vercel or Netlify are alternatives; Supabase cloud for the backend | Free tiers, automatic HTTPS (required for service workers and geolocation), deploy on every push |
| Quality and delivery | Git and GitHub, GitHub Actions, ESLint, Prettier, Vitest, React Testing Library, Playwright, pgTAP | Automated checks on every commit and a repeatable release |

### H.4 Decision Notes

- **Why a client app plus a managed backend.** With one developer and one week, this removes an application server to write, host and secure, and keeps privacy rules in the database where they bind every client.
- **Why not Next.js.** A logged-in family app gains little from server rendering, and a single-page app has fewer concepts to learn and debug in a week.
- **Why Supabase.** Authentication, database, row-level security, live chat and scheduling in one free-tier service. PostgreSQL provides the constraints and transactions that section D depends on.
- **Why the AI runs on the server and only suggests.** The key must stay private and every field must be checked before anything is saved. Reading conversation is error-prone and the chat is private, so suggestion cards keep a person in control and make mistakes cheap.
- **Why no photos yet.** Photos need storage, resizing and extra privacy handling, so photo sharing is left until after v0.
- **Fallback if React feels too heavy.** Plain JavaScript with Vite on the same Supabase backend. The schema, security rules and Scheduler are unchanged.
- **Free-tier cautions.** Free Supabase projects may pause after a period of inactivity. The AI service is pay-per-use, so set a spending limit with the provider. The repository is public, so keep every key in environment variables and git-ignore .env from the first commit. Check current limits before any demonstration.

### H.5 Pipelines

**Reminder and notification pipeline**

1. pg\_cron calls the send-reminders Edge Function every minute with a secret header.
2. The function creates occurrences for reminders that are due in the current minute in the time zone of the person each is for, ignoring conflicts so a repeat run creates nothing new. It also covers the previous 15 minutes (FR-039).
3. It marks pending occurrences older than 30 minutes as missed.
4. It creates event reminder notifications whose reminder time falls in the current minute.
5. For each new notification it writes the in-app record, sends Web Push to every subscription of the recipient and writes delivery\_log rows.
6. For due and missed reminders it writes the in-app notification first and then sends Web Push to every stored subscription of the recipient. If there is no subscription, the in-app notification is the only delivery.
7. Every minute it deletes expired location shares. Nightly at 19:00 UTC (03:00 in Malaysia) a pg\_cron job runs the retention clean-up in G.5 as a database function.
8. The same push sender delivers chat message notifications created by the chat trigger, so they arrive within 60 seconds. Retries follow L.2.
9. Done and Skip actions on a push open the app at the occurrence, and the app records the action with the member's own session; the service worker holds no credentials.

**AI chat suggestion pipeline**

1. When a chat message is saved, a database trigger calls the chat-suggest Edge Function.
2. The function waits about 5 seconds; if a newer message has arrived it hands over to that call, unless the oldest unchecked message (after families.ai\_checked\_until) is already 15 seconds old, so a check happens within 20 seconds in total.
3. If the family setting is on and the daily cap is not reached, it sends the latest message with up to 10 earlier ones, first names, today's date and the time zone to the AI service.
4. It validates the structured reply, drops duplicates and items already on the calendar or in open reminders, and saves up to 2 suggestion cards, at most 5 per family per hour.
5. Realtime shows the cards under the message. Nothing is created until a member taps a card, which calls an accept function.

**Quick-add**

1. The member types a sentence and presses Enter. The app calls the quick-add Edge Function.
2. The function checks the 20-per-day limit, sends the sentence, date, time zone and first names to the AI service, and validates the reply.
3. It returns up to 3 draft events so the app can show the preview card with Add, Edit and Cancel. If the member has switched on Add AI events without asking, it saves them and the app shows a notice with Undo.

**Registration gate (v0).** Public sign-up is switched off in Supabase Auth. Sign-up goes through a signup Edge Function: it checks the registration code (the REGISTRATION\_CODE secret) or a valid family invite code, and only then creates the user through the admin API (email unconfirmed) and asks Supabase Auth to send the email link through the custom SMTP server. A wrong code is refused before any message is sent. No phone number is collected (DEC-20). The v0 sign-up form therefore has a registration code field; the Demo login does not need one.

**Demo reset (v0 only).** Every night the Scheduler restores the demo family to its seed data (members, a few chat messages, reminders and events) and removes anything else created in it. Demo accounts are marked with profiles.is\_demo. The interface hides password, email and phone changes for them, the delete-account function refuses them, and the Scheduler restores their credentials every hour, because the auth provider cannot refuse a credential change by itself.

**Live update pipeline.** Triggers on every family-scoped table send a small signal (table name and operation, never row data) to a private Realtime broadcast channel `family:<id>`, and notification and profile changes to `user:<id>`. Realtime authorisation lets only members subscribe. On a signal the app refetches the affected queries through row-level security, so a reminder switched to Only us disappears for other members within 2 seconds.

### H.6 Environments and Deployment

| Environment | Purpose | Hosting | Data |
| --- | --- | --- | --- |
| Local | Development and tests | Vite dev server and the Supabase CLI local stack | Seed data only |
| Staging (optional) | Pre-release checks and pull-request previews | A preview deployment and a second Supabase project | Test data |
| Production | The v0 live link (real families come in v1) | GitHub Pages (or Vercel or Netlify) and the production Supabase project | Data of the test family in v0; real family data in v1 |

**Configuration**

| Variable | Used by | Secret |
| --- | --- | --- |
| VITE\_SUPABASE\_URL (browser); SUPABASE\_URL (functions, injected by the platform) | Browser and functions | No |
| VITE\_SUPABASE\_ANON\_KEY | Browser | No (public; protected by row-level security) |
| VITE\_VAPID\_PUBLIC\_KEY | Browser (push subscription) | No |
| VAPID\_KEYS\_JSON (the VAPID key pair as JWK, the push library's format) | Edge Functions (send-reminders) | Yes |
| SMTP credentials (Resend, or the Gmail fallback) | Supabase Auth settings | Yes |
| REGISTRATION\_CODE | Edge Functions (signup) | Yes |
| VITE\_DEMO\_MODE | Browser build (v0 only: shows the Demo login) | No |
| VITE\_DEMO\_PASSWORD | Browser build (v0 only; public by design) | No |
| VITE\_TURNSTILE\_SITE\_KEY | Browser (CAPTCHA widget) | No |
| Turnstile secret key | Supabase Auth CAPTCHA settings | Yes |
| SMS provider credentials (v1 only, DEC-20) | Supabase Auth phone settings | Yes |
| APP\_URL | Edge Functions (links in notifications) | No |
| VAPID\_SUBJECT | Edge Functions (contact for push services: the app's https URL, so no personal email is sent) | No |
| ILMU\_API\_KEY | Edge Functions | Yes |
| SUPABASE\_SERVICE\_ROLE\_KEY | Edge Functions only | Yes |
| CRON\_SECRET | pg\_cron, the chat trigger, send-reminders and chat-suggest (stored in Supabase Vault for the database side) | Yes |
| Vault demo\_password | pg\_cron (hourly demo credential reset; same value as VITE\_DEMO\_PASSWORD) | No (public by design) |
| AI\_FAKE | Edge Functions, local and tests only (1 = the deterministic stand-in instead of ILMU) | No |

Custom function secrets cannot start with SUPABASE\_; the platform injects SUPABASE\_URL, SUPABASE\_ANON\_KEY and SUPABASE\_SERVICE\_ROLE\_KEY into Edge Functions.

**Deployment flow**

1. A pull request runs lint, type check, unit tests and database tests in GitHub Actions.
2. Merging to main deploys the frontend automatically.
3. Database changes are migration files in the repository, reviewed, then applied with the Supabase CLI.
4. Edge Functions are deployed with the Supabase CLI after migrations.
5. Rollback: redeploy the previous frontend build. Fix database problems with a new forward migration, never by editing production by hand.

## I. API Specifications

### I.1 Conventions

This is the logical API contract between the interface and the backend. The frontend data layer maps each endpoint to the platform calls described below.

- **Implementation.** Simple resource operations are PostgREST calls (/rest/v1/table) protected by row-level security. Multi-step operations are database functions (/rest/v1/rpc/name) or Edge Functions (/functions/v1/name). Database functions raise errors whose message is an error code below, followed by a colon and the reason where there is one (for example invite\_invalid:expired); the frontend data layer converts every platform error into the error format below.
- **Authentication.** Every endpoint except those marked public requires an Authorization header with a Bearer access token valid for 1 hour. A user with an unverified email address is refused on every family endpoint.
- **Formats.** JSON over HTTPS. Identifiers are uuids, timestamps are ISO 8601 in UTC, dates without a time are YYYY-MM-DD.
- **Pagination.** List endpoints accept limit (default 30, maximum 100) and before or after (a cursor) and return newest first unless stated.
- **Concurrency.** Reminder and event edits send if\_updated\_at; a mismatch returns 409 conflict.
- **Rate limits.** Authentication follows D.1. Invite preview and acceptance allow 5 wrong codes per hour per user. Chat allows 30 messages per minute per member (FR-032). Quick-add allows 20 per member per day and AI checks 200 per family per day. All other endpoints rely on the platform's own limits in v0; a custom limit of 120 requests per minute per user is deferred to v1.

**Error format**

```json
{
  "error": {
    "code": "invite_invalid",
    "message": "This invite has expired. Ask a family member for a new one.",
    "reason": "expired",
    "fields": null
  }
}
```

| HTTP status | Code | When |
| --- | --- | --- |
| 400 | validation\_error | A field fails validation; fields lists them |
| 401 | unauthenticated | Missing, expired or invalid token, or wrong credentials |
| 403 | forbidden | The caller lacks permission, or the email address is unverified |
| 404 | not\_found | The item does not exist or the caller cannot see it |
| 409 | conflict | Stale edit, duplicate, limit reached, already used, already acted on, or visibility locked |
| 429 | rate\_limited | Too many requests; the Retry-After header gives seconds |
| 503 | ai\_unavailable | The AI service is down or a cap is reached; nothing was created |
| 500 | internal\_error | Unexpected failure; no internal details are returned |

### I.2 Endpoints

Permissions are stated in the Purpose column. All endpoints require authentication unless marked public.

**Authentication and account**

| Method and path | Purpose and permission | Request | Success | Errors |
| --- | --- | --- | --- | --- |
| POST /auth/signup (public) | Register an account | email, phone, password, display\_name, consent, registration\_code | 200 user pending verification | 400 validation\_error; 429 rate\_limited |
| POST /auth/verify-otp (public, v1) | Confirm a phone number with an SMS code (not used in v0, DEC-20) | phone, code | 200 access and refresh tokens | 400 validation\_error; 429 rate\_limited |
| POST /auth/login (public) | Log in | email or phone, password | 200 access and refresh tokens | 401 unauthenticated; 429 rate\_limited |
| POST /auth/logout | End this session | None | 204 | 401 unauthenticated |
| POST /auth/recover (public) | Send a password reset link | email | 200, always the same body | 429 rate\_limited |
| PUT /auth/password | Set a new password (reset link or current password) | new\_password, current\_password | 200 | 400 validation\_error; 401 unauthenticated |
| PUT /auth/contact | Change email address (phone number: v1); requires re-verification | email | 200 pending verification | 400 validation\_error; 409 conflict |
| GET and PATCH /me | Read or update own profile and settings | display\_name, avatar\_color, time\_zone, text\_size, language, notification\_prefs, quiet\_hours, show\_med\_titles\_in\_push, hide\_ai\_cards, ai\_events\_without\_asking | 200 profile | 400 validation\_error |
| DELETE /me | Delete own account | password | 204 | 400 validation\_error |

**Family and invites**

| Method and path | Purpose and permission | Request | Success | Errors |
| --- | --- | --- | --- | --- |
| POST /families (function create\_family) | Create a family; the caller becomes its first member | name, avatar\_kind, avatar\_value | 201 family and membership | 400 validation\_error; 409 conflict (already in a family) |
| GET and PATCH /families/current | Read the family; any member can rename, change the avatar or switch AI suggestions | name, avatar\_kind, avatar\_value, ai\_suggestions\_enabled | 200 family | 400 validation\_error; 404 not\_found |
| GET /families/current/members | List members | None | 200 user\_id, display\_name, avatar\_color, joined\_at | 401 unauthenticated |
| DELETE /members/me | Leave the family (the last member deletes it, after a warning in the interface) | None | 204 | 401 unauthenticated |
| POST and GET /invites | Create an invite, or list the caller's active invites | None | 201 id, code, link, expires\_at; or 200 list | 409 conflict (10 active invites) |
| DELETE /invites/id | Revoke an invite the caller created | None | 204 | 403 forbidden; 404 not\_found |
| GET /invites/code (public, rate limited) | Preview before joining | None | 200 family name and avatar, inviter name | 404 not\_found; 429 rate\_limited |
| POST /invites/code/accept (function accept\_invite) | Join the family | None | 200 family | 409 invite\_invalid with reason expired, used, revoked, already\_member or family\_full |

**Chat**

| Method and path | Purpose and permission | Request | Success | Errors |
| --- | --- | --- | --- | --- |
| GET /chat/messages | A page of messages, newest first, with their suggestion cards | limit, before | 200 list | 403 forbidden |
| POST /chat/messages | Send a message | body | 201 message | 400 validation\_error; 429 rate\_limited |
| DELETE /chat/messages/id (author) | Delete own message; its text is cleared | None | 204 | 403 forbidden; 404 not\_found |
| PUT /chat/messages/id/pin | Pin or unpin a message (any member) | pinned | 200 message | 409 conflict (3 pinned) |
| PUT /chat/read | Mark the chat read up to a time | up\_to | 204 | 401 unauthenticated |

**Reminders**

| Method and path | Purpose and permission | Request | Success | Errors |
| --- | --- | --- | --- | --- |
| GET /reminders | List by tab: mine, set\_by\_me, family or history | tab, limit, after | 200 list | 403 forbidden |
| GET /reminders/panel (computed in the client data layer from /reminders, reminder logs and repeat rules) | Today, Upcoming and Family for the Home sidebar | None | 200 sections | 401 unauthenticated |
| GET /dashboard (computed in the client data layer from /reminders, reminder logs and /events) | Events and reminders for Today and the next 7 days, merged in time order, with the reminder visibility rules (FR-045, FR-046) applied | None | 200 sections (today, next\_7\_days) | 401 unauthenticated |
| POST /reminders (function create\_reminder) | Create a reminder | title, category, starts\_at, repeat\_rule, end\_date, for\_user\_id, visibility, alert\_scope, alert\_user\_id, note, suggestion\_id (optional; marks the card accepted) | 201 reminder | 400 validation\_error; 403 forbidden; 409 conflict (suggestion already acted on) |
| GET and PATCH /reminders/id | Read, or edit (the person it is for or the creator) | Fields and if\_updated\_at | 200 reminder | 403 forbidden; 409 conflict |
| PUT /reminders/id/visibility | Switch Only us or Everyone | visibility | 200 reminder | 403 forbidden; 409 conflict (locked) |
| DELETE /reminders/id | Delete (the person it is for or the creator) | None | 204 | 403 forbidden |
| POST /reminder-logs/id/action | Record done, skip or done\_late; the first action wins and a repeat returns the recorded log | action | 200 log with already\_recorded | 403 forbidden; 409 conflict (done\_late after 24 hours) |
| POST /reminders/clear-done | Delete the member's ticked reminders that do not repeat | None | 200 deleted count | 401 unauthenticated |

**Calendar and AI**

| Method and path | Purpose and permission | Request | Success | Errors |
| --- | --- | --- | --- | --- |
| GET /events | Events in a date range, with repeat rules | from, to | 200 list | 400 validation\_error |
| POST /events (function create\_event) | Create an event | title, start and end or all\_day, category, participants, repeat, reminder, suggestion\_id (optional) | 201 event | 400 validation\_error; 409 conflict (suggestion already acted on) |
| PATCH and DELETE /events/id (creator) | Edit or delete the whole series | Fields | 200 event, or 204 | 403 forbidden; 404 not\_found |
| POST /events/quick-add (Edge Function) | Turn a sentence into up to 3 draft events for a preview; saves them only when the member has switched on Add AI events without asking | text (up to 300 characters) | 200 preview (events and a summary, nothing saved); 201 events saved and a summary when adding without asking is on; or 200 with a clarification question | 400 validation\_error; 429 rate\_limited; 503 ai\_unavailable |
| GET /ai-suggestions | Open suggestion cards for the family | status | 200 list | 401 unauthenticated |
| POST /ai-suggestions/id/accept (function) | Accept a card with a chosen action: event returns the preview data (or creates the event at once when Add AI events without asking is on); reminder returns pre-filled form data. Nothing is saved until the member saves | action | 200 created item or form data, and the updated card | 404 not\_found; 409 conflict (already acted on) |
| POST /ai-suggestions/id/dismiss | Hide the card for everyone | None | 204 | 409 conflict (already acted on) |

**Notifications, location and internal**

| Method and path | Purpose and permission | Request | Success | Errors |
| --- | --- | --- | --- | --- |
| GET /notifications | Newest first | limit, after | 200 list and unread\_count | 401 unauthenticated |
| POST /notifications/id/read and /notifications/read-all | Mark one or all as read | None | 204 | 404 not\_found |
| PUT and DELETE /push-subscriptions | Register or remove this device | endpoint, p256dh, auth, device\_label | 200, or 204 | 400 validation\_error; 409 conflict (5 devices) |
| PUT /location-shares/me | Start or update sharing | viewer\_ids, duration, lat, lng, accuracy\_m | 200 share | 400 validation\_error; 403 forbidden (viewer not in the family) |
| DELETE /location-shares/me | Stop sharing and delete the stored position | None | 204 | 401 unauthenticated |
| GET /location-shares | Shares visible to the caller | None | 200 name, lat, lng, accuracy\_m, updated\_at | 401 unauthenticated |
| POST /functions/send-reminders (internal) | Scheduled job; not callable by clients | Secret header | 200 counts | 401 unauthenticated |
| POST /functions/chat-suggest (internal) | Called by the database trigger after a chat message is saved | message id | 200 count of cards | 401 unauthenticated |

### I.3 Examples

**Pin a message:** request and 200 response

```json
PUT /chat/messages/e41a7c90-3b52-4f18-8d6a-0c9b2e7f5a14/pin
{ "pinned": true }
```

```json
{
  "id": "e41a7c90-3b52-4f18-8d6a-0c9b2e7f5a14",
  "kind": "message",
  "body": "Family dinner this Sunday, 7 PM at home.",
  "pinned": true,
  "pinned_at": "2026-11-30T09:10:00Z"
}
```

**Set a medication reminder for Mum, visible to everyone**

```json
POST /reminders
{
  "title": "Morning medication",
  "category": "medication",
  "starts_at": "2026-12-01T00:00:00Z",
  "repeat_rule": { "type": "daily" },
  "for_user_id": "9c2e41f7-0d3a-4b85-a6c9-7e5b1d2f8a03",
  "visibility": "everyone",
  "alert_scope": "everyone"
}
```

**Quick-add an event (preview):** request and 200 response

```json
POST /events/quick-add
{ "text": "Mum says there is a dinner next Saturday" }
```

```json
{
  "status": "preview",
  "events": [
    {
      "title": "Dinner",
      "all_day": true,
      "start_date": "2026-12-05",
      "everyone": true,
      "source": "ai_quick_add"
    }
  ],
  "summary": "Dinner, Saturday 5 December, all day, everyone"
}
```

**Accept a suggestion card as a reminder:** request and 200 response

```json
POST /ai-suggestions/2d8e5a10-9b37-4c64-b1f2-6a0c4e7d9f58/accept
{ "action": "reminder" }
```

```json
{
  "form": { "type": "reminder", "category": "other", "title": "Buy milk", "for_user_id": "9c2e41f7-0d3a-4b85-a6c9-7e5b1d2f8a03", "starts_at": null },
  "card": { "status": "open" }
}
```

## J. Non-Functional Requirements

Targets are measurable and each has a verification method. Section M describes how the tests are run.

| ID | Category | Requirement | Verification |
| --- | --- | --- | --- |
| NFR-01 | Performance | Largest Contentful Paint of 2.5 s or less (75th percentile) for Home on a mid-range Android phone over simulated 4G | Lighthouse CI |
| NFR-02 | Performance | Initial JavaScript of 250 KB or less gzipped; the calendar and map load on demand | Build size report |
| NFR-03 | Performance | 95th percentile response of 500 ms or less for the chat page, reminder panel and event list with 5,000 messages, 200 reminders and 100 events | k6 test |
| NFR-04 | Performance | Live updates reach other open sessions within 2 s (95th percentile) | Two-device test |
| NFR-05 | AI | A suggestion card appears within 10 s of the last message, and a quick-add result within 5 s (95th percentile) | Timed test run |
| NFR-06 | AI | At least 16 of 20 test chat snippets give the right suggestion and at most 2 of 20 casual messages give a false one; at least 18 of 20 quick-add sentences give the right event | Test sets |
| NFR-07 | Scalability | 50 families and 500 users on free tiers without schema change (A-07), with indexes on every foreign key and on (family\_id, created\_at), (reminder\_id, scheduled\_for) and (user\_id, created\_at) | Test with 500 synthetic users |
| NFR-08 | Scalability | The Scheduler run completes within 20 s at 500 users; ten times the load needs a paid plan and batching, not a redesign | Timing test |
| NFR-09 | Security | Zero unauthorised reads or writes in the row-level security test matrix (section K) | pgTAP |
| NFR-10 | Privacy | Reminders set to Only us are never returned to other members (except the alert recipient); location rows are deleted within 60 s of stop; only the latest messages, first names, the date and the time zone are sent to the AI service | pgTAP, function logs and manual check |
| NFR-11 | Availability | Target of 99% monthly availability. The platforms are free tier with no service level, so this is a goal, not a promise | External uptime monitor |

| ID | Category | Requirement | Verification |
| --- | --- | --- | --- |
| NFR-12 | Reliability | At least 95% of reminders arrive within 60 s; the Scheduler is idempotent and recovers from missed runs (FR-039) | Three-day test run |
| NFR-13 | Reliability | When live updates fail, data refreshes every 30 s; when push fails, the in-app notification centre still lists every notification; when the AI service is down or capped, the chat and forms work normally | Fault injection tests |
| NFR-14 | Cost | AI use stays within daily caps and monthly spending limits set with the providers | Usage report and provider limit |
| NFR-15 | Maintainability | TypeScript strict mode; ESLint and Prettier report zero errors in CI | CI |
| NFR-16 | Maintainability | At least 80% line coverage of business-logic modules (repeat rules, occurrence creation, permission helpers, validation schemas, suggestion validation) | Vitest coverage report |
| NFR-17 | Maintainability | Database changes exist only as versioned migration files in the repository; a new developer can run the app locally in 10 steps or fewer from the README | Code review and dry run |
| NFR-18 | Accessibility | WCAG 2.1 AA; Lighthouse accessibility score of 90 or more; no critical axe violations on main pages | axe in CI |
| NFR-19 | Compatibility | Latest two versions of Chrome, Edge, Firefox and Samsung Internet; Safari on macOS and iOS 16.4 or later; widths 320 to 1920 px; usable at 200% zoom and in Extra large text mode | Manual matrix |
| NFR-20 | Backup and recovery | Use the platform's automated backups where the plan includes them, plus a weekly logical export stored privately; recovery point of 7 days or less and recovery time of 1 day or less | Restore drill into a scratch project before launch |
| NFR-21 | Operations | Secrets are kept in the platform secret stores, with a private setup note listing where each lives | Review |
| NFR-22 | Privacy | A notice in the chat and the privacy notice state that messages go to an AI service, and the family setting stops all AI calls when off | Manual check and function logs |

## K. Security and Privacy

### K.1 Authentication and Authorisation

- Authentication uses Supabase Auth with a verified email address and a password (DEC-20). Access tokens last 1 hour and refresh silently until logout; an inactivity timeout is deferred to v1 (A-16). Sign-up and login are protected by a CAPTCHA (Cloudflare Turnstile, verified by Supabase Auth).
- Authorisation is enforced in the database with row-level security on every table. The interface hides what a user cannot do, but the database is the authority (C, G.4).
- Rules such as the pin limit, the invite limit, the reminder visibility lock and the AI caps are checked in database functions and policies, not only in the interface.
- The service role key and the AI key exist only in Edge Functions and CI secrets, never in browser code or the repository.
- Cross-family access is impossible by construction: every policy requires the caller's family to match the row's family.

**Demo accounts (v0 only).** The demo family's credentials are public by design. The family holds only fake data, is reset every night, cannot change a password or email address or delete itself (the interface hides these actions, the delete function refuses them, and the Scheduler restores demo credentials every hour), and is subject to the same daily caps for AI use and SMS.

**Public repository.** No secret is ever committed: the AI key, the service role key, the VAPID private key, the registration code, the SMTP password and the CAPTCHA secret live only in environment variables and function secrets. `.env` is git-ignored from the first commit and `.env.example` lists names only. A secret scan runs before the first push, and any key that leaks is rotated at once.

### K.2 Password Protection

- Passwords are hashed by the authentication provider with a modern salted algorithm. The application never stores or logs them.
- The policy is 8 to 72 characters with a letter and a number, and not equal to the email address (D.1). Breached-password checking SHOULD be enabled if the plan supports it.
- Failed logins are throttled (FR-005); reset links are single use and valid for 1 hour; changing a password ends other sessions.
- Passwords and tokens never appear in URLs, logs or error messages.

### K.3 Input Validation and Sanitisation

- Every input is validated twice: with Zod in the browser for fast feedback, and with database CHECK constraints or function checks as the authority.
- Database access uses parameterised queries only; functions never build SQL by joining strings.
- All user text (messages, titles, notes) is plain text, stored as entered and escaped on output by React. The application never uses innerHTML or dangerouslySetInnerHTML.
- Links in user text are shown as plain text and are not clickable in v0 (FR-022).
- Everything the AI returns is validated against a fixed schema (kind, title, date, time, person) and dropped if invalid.

### K.4 Protection Against Common Web Vulnerabilities

| Risk | Protection |
| --- | --- |
| Broken access control | Row-level security on every table; negative tests through the direct API (NFR-09) |
| Injection | Parameterised queries, no dynamic SQL, strict validation |
| Cross-site scripting | Plain-text content, React output escaping, no raw HTML, and a strict Content Security Policy set by a meta tag in the production build: default-src self; script-src self and the CAPTCHA host; style-src self and inline styles (needed by the map and dialog libraries); connect-src the Supabase project over HTTPS and WSS; img-src self, data and the map tile host; frame-src the CAPTCHA host |
| Cross-site request forgery | Bearer tokens sent in headers rather than cookies, so browsers never attach credentials automatically |
| Prompt injection through chat text | Chat text is sent as data with fixed instructions; the AI has no tools and can only return a schema-validated suggestion; nothing is created without a member's tap |
| Insecure design | Privacy by default, opt-in sharing, and a threat review of the sharing and AI features before release |
| Security misconfiguration | Least-privilege keys; secret scanning in CI. GitHub Pages cannot set custom response headers: it supplies HTTPS and HSTS, the Content Security Policy and Referrer-Policy are meta tags, and frame-ancestors and X-Content-Type-Options (which need Netlify or Vercel header files) are an accepted gap for v0 |
| Vulnerable components | npm audit and Dependabot alerts; lock files committed |
| Authentication failures | Rate limits, verified email address, CAPTCHA, generic error messages |
| Server-side request forgery | The push sender calls only endpoints stored from browser subscriptions, and only over HTTPS; the AI function calls only the configured AI service |

Accepted risk: the Supabase client keeps the session in browser storage, so an injected script could read it. The Content Security Policy, plain-text content and dependency hygiene reduce that risk.

### K.5 Data Encryption

- In transit: HTTPS (TLS 1.2 or later) everywhere with HSTS. Push payloads are encrypted by the Web Push protocol.
- At rest: provided by the hosting platforms. There is no application-level field encryption in v0 (A-16); reminder titles are protected by access control and, for medication, kept out of push text by default.

### K.6 User Privacy

- Explicit consent at sign-up, with a privacy notice listing what is stored (profile, chat, reminders, events, optional location), why, who can see it, that chat messages and quick-add sentences are sent to an AI service, and how to delete it all.
- Data minimisation: no location history, no analytics, no advertising and no third-party trackers. Only the latest chat messages, first names, the date and the time zone go to the AI service, never reminders or locations.
- Visibility is owner-controlled and transparent. Who can see my data (FR-101) lists every Everyone reminder about the member and every location viewer, with buttons to revoke.
- Retention limits (G.5) and deletion on request (FR-009, FR-019).
- Health-related reminders, chat and location are treated as sensitive. Check the AI provider's data terms.

### K.7 Access Control Summary

| Tables | Policy |
| --- | --- |
| Any family-scoped table | The caller must be a member of the row's family |
| families, family\_members, invites | Members read; any member changes the name and avatar; joining only through the accept\_invite function |
| chat\_messages, ai\_suggestions | Members read; writes as in C.2; suggestion cards are created only by server functions |
| reminders, reminder\_logs | The person it is for, the creator and the alert recipient; every member while visibility is Everyone; writes as in FR-045 and FR-046 |
| events, event\_participants | Members read; the creator writes |
| notifications, push\_subscriptions | The recipient only |
| location\_shares, location\_viewers | The sharer and listed viewers |
| audit\_log, delivery\_log, ai\_usage | No client access |

### K.8 Sensitive Information Handling

- Push text omits notes. A Medication reminder's title appears only if the member enables it (FR-092).
- Application logs and error reports redact chat text, reminder titles and notes, and coordinates.
- Location is stored only as the latest position and deleted on stop (FR-081, FR-083).
- The service worker caches only the app shell, never the chat, reminders or locations.
- Choosing Everyone for a Medication reminder shows a notice first, and the person it is for can always switch it back (FR-046).

### K.9 Audit Logging

| Event | Recorded |
| --- | --- |
| Account or family deleted | Actor, time, family |
| Invite created, revoked or used | Actor, invite id, time |
| Member left | Member, time |
| Family name or avatar changed | Actor, time |
| AI suggestions switched on or off | Actor, new value, time |
| Reminder visibility changed | Actor, reminder id, new value, time (no titles) |
| Location sharing started or stopped | Sharer, number of viewers, expiry, time (never coordinates) |
| Failed login bursts and lockouts | Kept in the authentication provider's logs |

The audit log is kept for 12 months (G.5) and is not readable by clients.

## L. Notifications and External Integrations

### L.1 Notification Matrix

| Notification | Trigger | Recipient | Delivery | Timing | User control |
| --- | --- | --- | --- | --- | --- |
| Reminder due | An occurrence is created | The person it is for | In-app and Web Push, with Done and Skip where supported (the action opens the app, which records it) | At the reminder time, within 60 s | Cannot be switched off (FR-094) |
| Reminder missed | A pending occurrence passes 30 minutes | The alert recipients (one member, or every other member) | In-app and Web Push | Within 60 s after the 30 minutes end | Missed reminder alerts toggle |
| New chat message | An ordinary message is sent | Members who turned it on | In-app and Web Push | Within 60 s | Chat messages toggle (off by default); mute |
| Event reminder | Event start minus the reminder offset | Event participants | In-app and Web Push | At the offset, within 60 s | Event reminders toggle |

### L.2 Delivery, Frequency and Failure Behaviour

| Channel | Behaviour | Retry and failure handling |
| --- | --- | --- |
| In-app | The record is written first, in the same transaction as the triggering event; a live subscription updates the bell | No retry needed. If the live connection is down, the list refreshes every 30 s |
| Web Push | Sent to every stored subscription of the recipient | A 404 or 410 response removes the subscription. After a timeout or 5xx response, retry after 1, 5 and 15 minutes: for reminder due and missed notifications only while the occurrence is still within 30 minutes or 1 hour respectively, for others for up to 1 hour. Every attempt is written to delivery\_log |
| Email | Sent by Supabase Auth through the custom SMTP server (Resend, or the Gmail fallback) for verification links and password resets | Handled by Supabase Auth; the member can press Resend after 60 seconds |
| SMS (v1) | Not used in v0 (DEC-20). In v1, phone verification codes sent by Supabase Auth through the SMS provider | Resend once per 60 seconds per user and a project-wide hourly cap, behind a CAPTCHA |

- Each notification has a dedupe key, so a repeated Scheduler run cannot create it twice.
- A device receives at most one push per notification. When the app is in the foreground, an in-app toast replaces the push.
- If a recipient would receive 5 or more pushes within one minute, the system SHOULD combine them into one push saying You have N new updates.

### L.3 User Notification Preferences

Members control notifications in Settings (FR-093 to FR-096): a toggle per type for push, optional quiet hours for push, a list of subscribed devices with Remove, and Show reminder titles for Medication. Quiet hours never apply to reminder due or reminder missed. Only Reminder due cannot be switched off.

### L.4 External Services

| Service | Used for | Data it receives | If it fails |
| --- | --- | --- | --- |
| Supabase | Database, authentication, live updates, scheduled functions | All application data | New data cannot load; the installed app shell opens read-only with an Offline banner |
| AI service | Turning chat text and quick-add sentences into suggested items | The latest message and up to 10 before it, first names, today's date, the time zone | No cards appear; quick-add opens the plain form; the chat and reminders are unaffected |
| Resend | Authentication emails | Recipient address, subject and message text | Emails are delayed or lost; in-app notifications are unaffected; one retry as in L.2 |
| SMS provider (through Supabase Auth, v1 only) | Phone verification codes; not used in v0 (DEC-20) | The phone number and the one-time code | Codes are delayed; the member can resend or use email instead |
| Browser push services (run by browser vendors) | Delivering Web Push | An encrypted payload and the device endpoint | Push is missed; the in-app centre remains |
| OpenStreetMap tile servers | Map background | Tile requests, which reveal the viewer's IP address and map area | The map background is blank; the list of people and update times remains |
| GitHub Pages (or Vercel or Netlify) | Serving the static app | Page requests | The app cannot be opened; an installed app opens from its cache |

## M. Testing and Acceptance

### M.1 Test Strategy

| Level | Scope and examples | Tools | When run |
| --- | --- | --- | --- |
| Unit | Repeat rules (FR-038), occurrence timing and the 30-minute rule (FR-039, FR-042), permission helpers, Zod schemas, suggestion schema validation | Vitest | Every commit |
| Integration: database | Row-level security matrix, constraints, triggers and functions (create\_family, accept\_invite, accept suggestion, reminder actions) with several test users | Supabase CLI with pgTAP | Every commit that touches migrations |
| Integration: functions | send-reminders with a fake clock, and chat-suggest and quick-add with a mocked AI service, mocked push and email, and double runs to prove idempotency | Vitest against the local stack | Before release |
| AI evaluation | 20 chat snippets and 20 quick-add sentences with expected results, run against the real AI service | A script with a fixed test set | Before release and after any change to the instructions or model |
| End to end | Core journeys using two browser contexts (see M.2) | Playwright | Before release and nightly |
| UI and component | Chat, reminder form, empty and error states, responsive breakpoints at 375, 768 and 1280 px, keyboard paths | React Testing Library and Playwright screenshots | Components on every commit; screenshots before release |
| Accessibility | Automated rules on every main page, and a manual screen reader pass | axe with Playwright; VoiceOver or TalkBack | Before release |
| Security and performance | Negative access tests, header and Content Security Policy checks, dependency audit, secret scan; page load budget, API and live-update latency, Scheduler duration | pgTAP, curl scripts, npm audit, a secret scanner, Lighthouse CI, k6 | Before release; audit weekly |

### M.2 Important Test Scenarios

| ID | Scenario | Expected result | Feature |
| --- | --- | --- | --- |
| TS-01 | Register, verify, create a family, invite and join with a second account | Both see each other; total time is 3 minutes or less | D.1, D.2 |
| TS-02 | Use an expired, a revoked and a used invite | Each is rejected with its own message | D.2 |
| TS-03 | A non-member reads and writes another family's chat through the direct API | Zero rows returned and every write refused | D.3 |
| TS-04 | Send a message; delete your own message | Appears on the second device within 2 seconds; the stored text is cleared | D.3 |
| TS-05 | Pin three messages, then pin a fourth | Each appears in the banner for everyone; the fourth pin asks which to unpin | D.3 |
| TS-06 | A reminder one minute ahead, with the Scheduler run twice | One occurrence and one notification | D.4 |
| TS-07 | A daughter sets a medication reminder for Mum, visible to Everyone, alert to everyone; Mum ignores it | Missed after 30 minutes; every member sees Missed and is alerted once | D.4 |
| TS-08 | Another member reads an Only us reminder through the API | The reminder is not returned | D.4 |
| TS-09 | The person it is for switches Everyone to Only us; the creator tries to switch back | The switch back is refused | D.4 |
| TS-10 | Add a reminder titled Buy milk for a member, visible to Everyone; the member ticks it; then Clear done | Syncs within 2 seconds; the tick shows who and when; Clear done removes it after a confirmation | D.4 |

| ID | Scenario | Expected result | Feature |
| --- | --- | --- | --- |
| TS-11 | An event with a 15-minute reminder; a non-creator tries to edit | Participants are notified within 60 seconds; the edit is refused | D.5 |
| TS-12 | A yearly birthday on 29 February | It appears on 28 February in a non-leap year | D.5 |
| TS-13 | Quick-add dinner next Saturday at 7 PM; Cancel once, then Add | The right preview appears within 5 seconds; Cancel saves nothing and Add saves the event | D.5 |
| TS-14 | Chat message: there will be a dinner this Sunday; two members tap Add to calendar | A calendar card within 10 seconds; one event is created | D.6 |
| TS-15 | Chat messages: help to buy milk later, ok, haha, on my way | A reminder card (Buy milk) for the first; no card for the others | D.6 |
| TS-16 | Switch AI suggestions off, then chat | No AI calls in the logs; a system line tells everyone | D.6 |
| TS-17 | Start and stop location sharing; a non-viewer reads the position | Nothing stored before start; deleted within 60 seconds of stop; the non-viewer gets no rows | D.7 |
| TS-18 | Browser notifications are blocked | In-app notifications still work and a banner explains | D.8 |
| TS-19 | The last member deletes their account | A warning first; afterwards no family data remains | D.1, D.2 |
| TS-20 | Extra large text at 200% zoom | No horizontal scrolling on the main pages | D.9 |
| TS-21 | Register with an email address and confirm it; try a wrong registration code | The email confirmation is needed to reach onboarding; no phone number is asked for (DEC-20); a wrong registration code is refused before any email is sent | D.1 |
| TS-22 | A Missed reminder with push unavailable for the alert recipient | One in-app notification for the recipient, shown with the bell count as soon as the app is open; no other channel is used | D.4, D.8 |
| TS-23 | Demo login as two different demo members on the live link, in two browsers | Both sessions work without sign-up and see the same chat; a password change is refused; the demo data resets overnight | D.1 |

### M.3 Acceptance Criteria and Release Gate

The acceptance criteria for each feature are in section D. A release is acceptable when all of them pass, as summarised here.

| Feature | Acceptance criteria | Test scenarios |
| --- | --- | --- |
| D.1 Accounts | AC-1.1 to AC-1.5 | TS-01, TS-19, TS-21, TS-23 |
| D.2 Family | AC-2.1 to AC-2.5 | TS-01, TS-02, TS-19 |
| D.3 Home chat | AC-3.1 to AC-3.6 | TS-03 to TS-05 |
| D.4 Reminders | AC-4.1 to AC-4.7 | TS-06 to TS-10, TS-22 |
| D.5 Calendar | AC-5.1 to AC-5.6 | TS-11 to TS-13 |
| D.6 AI assistant | AC-6.1 to AC-6.6 | TS-14 to TS-16 |
| D.7 Location sharing | AC-7.1 to AC-7.5 | TS-17 |
| D.8 Notifications | AC-8.1 to AC-8.4 | TS-18, TS-22 |
| D.9 Profile and settings | AC-9.1 to AC-9.3 | TS-20 |

**Release criteria**

- Every acceptance criterion in section D passes on the production build.
- No open defect is rated critical or high; medium defects have a recorded decision.
- The row-level security matrix and the privacy checks in NFR-09 and NFR-10 pass.
- The AI evaluation meets NFR-06 on the production configuration.
- The Lighthouse and axe targets in NFR-01 and NFR-18 are met on the main pages.
- At least one family member other than the developer has completed the core journeys on their own device (SC-7).

## N. Development Roadmap

These are build phases of v0, the GitHub repository with a live link, not feature phases. Every feature in section D ships together. Phases overlap, and staging deployments begin on Day 1. Day 1 is 1 December and Day 7 is 7 December: commits are made only in that window. The submission (live link, repository, 2-minute demo video, and one line on who the app is for with proof of use) is due on 8 December at 12:00 (assumed Malaysia time).

### N.1 Build Phases

| Phase | Objectives | Deliverables | Dependencies | Days |
| --- | --- | --- | --- | --- |
| 1. Project setup and foundation | Repository, tooling, environments, continuous integration, design tokens | Public GitHub repository (first commit on 1 December) with .gitignore and .env.example, Vite React TypeScript app, local and hosted Supabase projects, lint and test pipeline, GitHub Pages deployment workflow, seed data | None | Day 1 morning |
| 2. Core backend and database | Schema, security and server-side rules | Migration files for every table in G, row-level security policies, functions (create\_family, accept\_invite, create\_event, create\_reminder, accept\_suggestion), pgTAP tests | Phase 1 | Days 1 to 2 |
| 3. Core frontend and UI | App shell and authentication screens | Login, sign-up, verification, onboarding, join, the app shell (family header, left sidebar, bottom tab bar), toasts, banners, form components, large text mode | Phase 1 | Days 1 to 2 |
| 4. Main feature implementation | The features in section D | Chat and pinned messages, calendar, reminders, location sharing, Profile and Settings | Phases 2 and 3 | Days 2 to 6, in the order of N.2 |
| 5. Integration and notifications | AI, push, email and scheduling | AI Edge Functions (quick-add and chat suggestions), send-reminders function, pg\_cron schedule, service worker and push subscription flow, Resend integration, notification centre | Phase 4 (chat, calendar, reminders) | Days 4 to 5 |
| 6. Testing and bug fixing | Verify against the acceptance criteria | Unit, database, end-to-end, accessibility, security and AI evaluation results; fixes; a test with a real family member | Phases 4 and 5 | Days 6 to 7 |
| 7. Deployment and handover | Deployment to the live link and a complete GitHub repository | Production Supabase project, secrets, PWA install check, backup export and restore drill, uptime monitor, spending limit for the AI service, README | Phase 6 | Day 7 |
| 8. v1: real-life implementation | Make v0 ready for real families | The v1 candidate scope in B.6 (rollout to real families, privacy notice and terms, production hosting, monitoring, reminder reliability, accessibility audit) and chosen enhancements, ordered by feedback from the real-family test | Release of v0 | After v0 |

### N.2 Day-by-Day Build Plan

| Day | Focus | Exit check |
| --- | --- | --- |
| 1 | Repository, Supabase project (database), schema with security rules, sign-up, login, verification, family creation (name and avatar) and invites | A second account joins a family locally and on staging |
| 2 | App shell and navigation (family header, left sidebar, bottom tab bar); Home as the family chat: live messages, delete, pinning, unread badge | Two devices chat live; a pinned message shows in the banner on both |
| 3 | Shared calendar (month, week, agenda, event reminder setting); Profile and Settings (including Account); recruit the real-family tester | An event created on one device appears live in all three views on another |
| 4 | AI: calendar quick-add and chat suggestion cards (Edge Functions, AI service, accept and dismiss, preview with Add, Edit and Cancel, the two test sets of 20) | Both test sets meet their targets on staging |
| 5 | Reminders: create, panel, visibility, Done and Skip, Scheduler (reminders and event reminders), Web Push, notification centre; test with a parent | A reminder and an event reminder reach a real phone within 60 seconds and the creator sees the status |
| 6 | The Dashboard of upcoming events and reminders, tick-off and Clear done, Who can see my data, location sharing | Each passes its acceptance criteria |
| 7 | Accessibility and large text pass, polish, final deployment to the live link, a complete README in the GitHub repository, full acceptance run, demo family seed and nightly reset, real-family usage and proof (screenshot, quote or photo), 2-minute demo video, short demo script | The release criteria in M.3 are met |

**Cut line.** If time runs short, drop in this order: location sharing, the month and week calendar views (the agenda stays), then pinned messages. Never cut reminders or the Home chat (B.5). If the AI service causes trouble, the plain event and reminder forms can ship without it.

Delivery risks and their mitigations are listed in section 14 of the PRD tab. The task-level plan is `docs/superpowers/plans/2026-12-01-familyhub-v0.md`, tracked in `docs/build-plan-tasks.csv`.

## Review of This Document

While writing, the specification was reviewed for missing requirements, contradictions, unclear descriptions and incomplete workflows. These are the issues found and how each was resolved.

| Issue found | Resolution |
| --- | --- |
| The PRD tab summarises the product and is shorter | This specification is authoritative for requirements and data; the PRD tab is the short summary |
| Earlier versions included tasks, projects, a Medication project, an earlier dashboard design (now replaced by the Dashboard of upcoming events and reminders), check-in, a separate grocery list, a post feed, a photo album and an admin role | All removed; this specification covers the current scope only (B.4) |
| Earlier drafts had an announcement function with its own message type | Removed; a member pins a message when it needs to stay visible (DEC-02, D.3) |
| Earlier drafts treated shopping as a special reminder type with no required time | Removed; an errand such as Buy milk is an ordinary reminder with a time, ticked off with Done (DEC-04, A-20, FR-034, FR-048) |
| The Everyone option can expose health information to the whole family | Private by default, a notice before choosing Everyone for medication, a visibility lock the person it is for controls (FR-046) |
| Reading the chat sends family conversation to a third-party AI service | A notice, a family switch, minimal data, daily caps and no storage of raw output (FR-067, FR-074 to FR-077) |
| The AI cannot read a WhatsApp group | The conversation must happen inside FamilyHub (A-14, DEC-03) |
| Participants of a new event are not told until the reminder | Accepted gap for v0 |
| Location sharing cannot work in the background | Stated openly in D.7 and A-08 so expectations are correct |
| With no admin, a member added by mistake cannot be removed | Accepted for v0; they can leave on their own (A-13, DEC-07) |
| The scope is large for one week | Flagged as a risk in the PRD tab; the cut line and build order are defined in N.2 |
| Earlier drafts called the one-week build v1 | Renamed v0 throughout. v1 now means the real-life implementation; its candidate scope is in B.6 and N.1 |
| A public live link lets anyone sign up | Sign-up needs the owner's registration code or a valid family invite code, checked on the server before any email is sent (DEC-15); daily caps, a spending limit on the AI service, and a nightly reset of the demo family. The repository and the live link are both public (DEC-12), so no secret key is committed |
| A reviewer should be able to try several accounts without signing up or receiving a code | A Demo login with a ready-made demo family on the v0 live link; demo accounts hold only fake data, are reset nightly and cannot change credentials (B.5, D.1, K) |
| The host checks commits made between 1 and 7 December | A public repository, a first commit on Day 1 (1 December) and at least one commit on each working day; nothing committed earlier (B.5, N.2) |
| Reminder repeat options differed: the PRD listed yearly, FR-038 listed every N days | Both are supported: none, daily, weekly on chosen days, monthly, yearly, every N days; missing dates fall on the month's last day (PRD 7.3, FR-038, G.2) |
| B.2 said email or phone, while FR-001, DEC-08 and the PRD require both | B.2 now says email and phone |
| The PRD data model used older column names (large\_text, timezone, repeat\_rule on events, keys, payload) | PRD 11.3 now uses the G.2 names and says G is authoritative |
| PRD build plan put the Dashboard on Day 5 and SMS checks on Day 6, unlike N.2 and the tracker | PRD 13 now matches N.2 |
| The PRD defaulted the missed alert to everyone for Everyone reminders; FR-037 did not | FR-037 now includes that default |
| FR-022 shows links as plain text, K.3 rendered them as links | Links are plain text in v0 (K.3) |
| The Day 3 exit check needed an event reminder to arrive, but the Scheduler is built on Day 5 | Day 3 checks live events in all views; event reminder delivery is checked on Day 5 (N.2) |
| N.1 put the authentication screens on Day 2, N.2 on Day 1 | Phase 3 runs on Days 1 to 2 |
| M.3 omitted TS-21, TS-22 and TS-23 that the traceability table lists | Added to M.3 |
| G.2 de-duplicated suggestions per message, FR-073 across the family by kind, title and date | ai\_suggestions.dedupe\_key, unique per family |
| Reminders had no stored time zone, but repeat rules and AC-9.3 need one | reminders.time\_zone, updated when the person changes theirs |
| Demo accounts were to be "marked" with no column; the chat hand-over had no state; push retries had no state | profiles.is\_demo, families.ai\_checked\_until, notifications.push\_status, push\_attempts and next\_push\_at |
| Browser variables need the VITE\_ prefix; CAPTCHA, APP\_URL and VAPID\_SUBJECT were missing | H.6 configuration table updated |
| Supabase Auth on the hosted plan offers no per-account lockout, no per-number SMS cap, no five-wrong-codes rule and (on the free plan) no inactivity timeout | FR-003, FR-005, A-16, E.2, E.7, AC-1.2, K.1, L.2 and TS-21 state what v0 enforces (CAPTCHA, provider rate limits, hourly SMS cap); the rest is v1 (DEC-19) |
| Phone verification needs a paid SMS provider, and a Twilio trial only texts numbers verified by hand, so testers could not finish sign-up | DEC-20: v0 is email-only (FR-001, FR-003 to FR-008, A-04, A-11, A-19, F1, TS-21, the auth screens); adding and verifying a phone number in Settings is v1. profiles.phone stays |
| GitHub Pages cannot send custom security headers | CSP and Referrer-Policy as meta tags; the remaining headers are an accepted v0 gap (K.4) |
| Sign-up through the public Auth API would bypass the registration code | Public sign-up is off; the signup function creates users through the admin API after checking the code (H.5) |
| The auth provider cannot refuse a credential change for demo accounts | The interface hides it and the Scheduler restores demo credentials hourly (H.5, K.1) |
| A reminder switched to Only us cannot be removed from other screens by row change events, which row-level security filters out | Live updates use content-free broadcast signals followed by a refetch (H.5) |
| A service worker has no session to record Done or Skip | Push actions open the app, which records them (H.5, L.1) |
| Chat push had no sender | The Scheduler's push sender delivers it within 60 seconds (H.5) |
| Resend cannot send to other people's addresses without a verified domain | Gmail SMTP with an app password is the fallback (H.3, L.2) |
| A custom limit of 120 requests per minute needs an API server that v0 does not have | Deferred to v1 (I.1) |
| The panel and dashboard functions duplicated repeat-rule logic in SQL | Computed in the client from one shared repeat-rule module (I.2) |
| Q-01 (name) and Q-02 (reminder channels) were open | Resolved: DEC-17 and DEC-18 |
| Edge Function errors and database errors had no shared shape | Database errors carry code:reason; the browser converts both into the I.1 format (I.1) |
| Timed repeating events had no time zone for their wall-clock time | events.time\_zone (G.2) |
| The build tracker listed an Anthropic Console account, but the AI service is the ILMU API | The tracker now lists the ILMU API key from the organiser |

### Traceability

| Feature | Requirements | Main tables | Tests |
| --- | --- | --- | --- |
| D.1 Accounts | FR-001 to FR-010 | profiles | TS-01, TS-19, TS-21, TS-23 |
| D.2 Family | FR-011 to FR-019 | families, family\_members, invites | TS-01, TS-02, TS-19 |
| D.3 Home chat | FR-020 to FR-033 | chat\_messages, chat\_reads | TS-03 to TS-05 |
| D.4 Reminders | FR-034 to FR-052 | reminders, reminder\_logs | TS-06 to TS-10, TS-22 |
| D.5 Calendar | FR-053 to FR-064 | events, event\_participants, ai\_usage | TS-11 to TS-13 |
| D.6 AI assistant | FR-065 to FR-077 | ai\_suggestions, ai\_usage | TS-14 to TS-16 |
| D.7 Location sharing | FR-078 to FR-088 | location\_shares, location\_viewers | TS-17 |
| D.8 Notifications | FR-089 to FR-097 | notifications, push\_subscriptions, delivery\_log | TS-18, TS-22 |
| D.9 Profile and settings | FR-098 to FR-105 | profiles, families | TS-20 |
