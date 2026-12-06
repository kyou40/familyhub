# Acceptance run

Spec section M.3; plan Task 31. First run on 1 December 2026 (Malaysia time) against commit
`f1a397f`. Refreshed on 6 December 2026 against `3dfc8b5` (the live build), after the owner's
changes DEC-21 to DEC-35; see [Changes since the first run](#changes-since-the-first-run).

**Status key**

- **Pass**: checked in this run or in an earlier recorded run, with the evidence named.
- **Pass, local**: passed on the local stack; the live link runs the same code and migrations.
- **Owner**: needs a real phone, a second tester or the live link in a way this run could not do. These are the open items at the end.

## Suites run for this record

| Suite | Command | Result |
| --- | --- | --- |
| Unit and component | `npx vitest run` | 59 files, 365 tests, all pass (6 December, after the review fixes) |
| Database (pgTAP) | `supabase test db` | 31 files, 337 tests, all pass (6 December, after the review fixes) |
| End to end (Playwright, functions with `AI_FAKE=1`) | `npx playwright test` | 10 tests, all pass (3.0 min, 6 December) |
| AI evaluation (real ILMU, `ilmu-mini-v3.3`) | `npx tsx tests/ai/run-eval.ts` | 6 December, two runs, both pass: quick-add 20/20 both runs, snippets 20/20 and 19/20, casual false 0/25 both runs; harder set (DEC-35, English, Malay and Chinese) quick-add 10/10, snippets 15/15, casual false 0/12 in both runs ([results](ai-eval-results.md)) |

The database file names below are in `supabase/tests/database/`; e2e titles start with
their scenario ID.

## D.1 Accounts

| Criterion | Status | Evidence |
| --- | --- | --- |
| AC-1.1 Register, confirm the email and reach onboarding in under 2 minutes | Pass | e2e TS-01 (whole journey with a second account in 5.3 s); the owner signed up and confirmed by email on the live link on 1 December |
| AC-1.2 Wrong password gives one generic error; no login without the CAPTCHA | Pass, local | Login shows one message for any failure and refuses to submit without a Turnstile token; Turnstile is on in the hosted Auth settings; unit test: demo login sends the CAPTCHA token |
| AC-1.3 A reset link works once and then expires | Owner | Uses Supabase's one-time recovery link; not re-run in this pass |
| AC-1.4 An unverified user cannot read or write family data | Pass | `01_identity` (unverified is not verified), `02_family` (unverified cannot join), `10_rls_matrix`; unit tests route unverified users to /verify |
| AC-1.5 Deleting an account removes private data; messages stay as Former member | Pass | `05_account` (profile deleted, messages stay as Former member, last member deletes the family) |

## D.2 Family

| Criterion | Status | Evidence |
| --- | --- | --- |
| AC-2.1 Invite, join and see each other within 3 minutes | Pass | e2e TS-01; `02_family` (both members listed) |
| AC-2.2 Expired, revoked or used codes get their own message | Pass | e2e TS-02; `02_family` |
| AC-2.3 A member of a family cannot join another | Pass | `02_family` (one family per user) |
| AC-2.4 Any member changes name and avatar; a system line appears | Pass | `03_chat` (rename posts a system line) |
| AC-2.5 The last member leaving after the warning leaves no family data | Pass | `02_family` (last member leaving deletes the family), `05_account` |

## D.3 Home chat

| Criterion | Status | Evidence |
| --- | --- | --- |
| AC-3.1 A message reaches another member within 2 seconds | Pass, local | e2e TS-04 (two browsers, 2-second limit); measured 57 ms on Day 2. Two real phones: owner |
| AC-3.2 Pinned messages show for everyone; a fourth pin asks which to unpin | Pass | e2e TS-05; `03_chat` |
| AC-3.3 A member deletes only their own messages | Pass | `03_chat` (only the author deletes); e2e TS-04 |
| AC-3.4 A non-member cannot read or send messages | Pass | `03_chat`, `10_rls_matrix` (TS-03) |
| AC-3.5 Scrolling to the top loads 30 older messages | Owner | Built as pages of 30 (`src/features/chat/api.ts`), and jumping to an old pinned message loads older pages; no automated test or recorded check |
| AC-3.6 A reminder ticked in the panel updates for the people who can see it within 2 seconds | Pass, local | e2e TS-10 (the other member's tick shows Done by them) |

## D.4 Reminders

| Criterion | Status | Evidence |
| --- | --- | --- |
| AC-4.1 One occurrence and one notification, not two | Pass, local | TS-06 on Day 5: two Scheduler runs gave 1 occurrence and 1 notification; unique key on (reminder, time); unit: the Scheduler plan is pure |
| AC-4.2 Done on one device shows for everyone within 2 seconds | Pass, local | e2e TS-10 |
| AC-4.3 Missed after 30 minutes; the alert recipient is notified once | Pass, local | TS-07 on Day 5: missed after 31 minutes, Dad alerted once, no duplicate on a second run. Push to a real phone: owner |
| AC-4.4 Only us cannot be read by another member; Everyone shows for all | Pass | `07_reminders`, `10_rls_matrix` (TS-08) |
| AC-4.5 Buy milk for a member, visible to Everyone; tick shows who and when; Clear done | Pass | e2e TS-10 |
| AC-4.6 After the person it is for sets Only us, the setter cannot set Everyone | Pass | `07_reminders` (TS-09) |
| AC-4.7 Safety notice the first time a Medication reminder is created | Pass | Unit: ReminderForm shows the notice once (FR-047) |

## D.5 Calendar

| Criterion | Status | Evidence |
| --- | --- | --- |
| AC-5.1 An event appears in month, week and agenda for another member within 2 seconds | Pass, local | Day 3 check: 187 ms in the open week view; also in month and agenda |
| AC-5.2 An event reminder arrives within 60 seconds of the offset | Pass, local | Unit: reminds 15 minutes before; the Scheduler runs every minute (live cron active). Real phone: owner |
| AC-5.3 A yearly birthday is on the right date every year | Pass | Unit: 29 February birthday falls on 28 February in other years (TS-12) |
| AC-5.4 A non-creator cannot edit or delete an event through the API | Pass | `04_events` |
| AC-5.5 Dinner next Saturday at 7 PM previews correctly within 5 seconds; at least 18 of 20 sentences right | Pass | Real ILMU preview in 1.3 s on Day 4; e2e TS-13; evaluation 20/20 and 19/20 |
| AC-5.6 Cancel saves nothing; auto-add saves with Undo; unclear sentences ask | Pass | Unit: Cancel and Add, Undo deletes, clarification adds nothing; e2e TS-13 |

## D.6 AI assistant

| Criterion | Status | Evidence |
| --- | --- | --- |
| AC-6.1 "There will be a dinner this Sunday" gives a calendar card with the right date within 10 seconds | Pass | TS-14 on Day 4: card in 7 s, Sunday 6 December; cards confirmed on the live link by the owner |
| AC-6.2 "Help to buy milk later" gives a Buy milk reminder with no time | Pass | Evaluation snippet; live retest by the owner after the fix in `bb0fde1` |
| AC-6.3 At least 16 of 20 snippets right; at most 2 of 20 casual messages give a false card | Pass | Evaluation on 6 December: 20/20 and 19/20 snippets, 0 of 25 casual false cards (first run 18/20, 0/20) |
| AC-6.4 Nothing without a tap; two members adding at once create one item | Pass | `06_ai` (create_event twice with one card conflicts); TS-14 race on Day 4 |
| AC-6.5 Switching off stops all AI calls and posts a system line | Pass, local | TS-16 on Day 4: system line, 0 pg_net calls, 0 cards |
| AC-6.6 At the daily cap the chat still works and no card appears | Pass, local | This run: with the family's checks at 208 of 200, a new message was saved and chat-suggest replied `{"cards":0,"skipped":"daily_cap"}`; test rows removed afterwards |

## D.7 Location sharing

| Criterion | Status | Evidence |
| --- | --- | --- |
| AC-7.1 Nothing requested or stored before Start sharing | Pass, local | `09_location` (nothing shared by default); the browser is asked only from the Start sharing button. Real phone: owner |
| AC-7.2 Stop deletes the position within 60 seconds | Pass | `09_location` (stop deletes the position); the Scheduler removes expired shares every minute |
| AC-7.3 A non-viewer gets no rows from a direct read | Pass | `09_location`, `10_rls_matrix` (TS-17) |
| AC-7.4 A position older than 15 minutes is grey with its age | Pass | Unit: staleness (Last seen N minutes ago) |
| AC-7.5 The sharing banner shows on every screen while sharing | Owner | Built into the app shell's banner area, which every signed-in page shows; no automated test or recorded check |

## D.8 Notifications

| Criterion | Status | Evidence |
| --- | --- | --- |
| AC-8.1 The unread count updates live and drops when an item is opened | Pass | Unit: Bell caps at 99+ and updates; `08_notifications` (mark all as read) |
| AC-8.2 Tapping a notification opens its target and marks it read | Pass | Unit: clicking an item marks it read and opens its target |
| AC-8.3 A Medication push has no title unless the member enabled it | Pass | Unit: push policy hides a medication title unless opted in. Real phone: owner |
| AC-8.4 Without push, a Missed alert is in the notification centre | Pass, local | TS-07 and TS-22 on Day 5: in-app notification created with no device registered |

## D.9 Profile and settings

| Criterion | Status | Evidence |
| --- | --- | --- |
| AC-9.1 Large text applies at once and survives logout | Pass | Unit: Extra large applies at once and is saved to the profile; e2e TS-20 |
| AC-9.2 Who can see my data lists shares and viewers; buttons work | Pass | Unit: lists shared reminders and location viewers and switches one to Only us |
| AC-9.3 A time zone change affects only occurrences not yet created | Pass | `07_reminders` (Kuala Lumpur to London keeps 8 AM local) |

## Other scenarios

| Scenario | Status | Evidence |
| --- | --- | --- |
| TS-18 Browser notifications blocked | Pass, local | Settings and the push offer explain that notifications are blocked and that reminders still appear in the app; unit: a browser without push is reported as unsupported |
| TS-20 Extra large text, no sideways scrolling | Pass | e2e TS-20 at 320 px |
| TS-21 Email only, wrong registration code refused | Pass | Unit: sign-up asks no phone, code check ignores case and invisible characters and rejects others; live sign-up by the owner |
| TS-23 Demo login, two members, two browsers, on the live link | Owner | The live login page shows Try the demo family (Mum, Dad, Kid) on 6 December, so the repository variables are set. The buttons need the CAPTCHA check, which only a person completes. Local: Mum's demo login opened the seed chat and a password change was refused |

## Changes since the first run

The owner asked for these changes between 2 and 6 December. Each is in the decision log
(spec part 1, DEC-21 to DEC-35), has tests that failed first, and went live with the owner's
go-ahead. The suites above cover all of them.

| Decision | What changed | Evidence |
| --- | --- | --- |
| DEC-21 to DEC-24 | Macaron look and member colour themes, sticky-note reminders, @mentions, chat bubbles, replies, reactions, stars, translate | pgTAP `12_chat_extras`, `15_mentions`; unit and component tests; e2e mentions and TS-05 |
| DEC-25 to DEC-27 | @AI in the chat, voice notes to text, places from the chat, no card for wishes or requests to @AI | pgTAP `13_voice`, `17_ai_reply`, `19_places`, `22_place_cards`; unit `ai-reply`, `intent`, `place-suggestion`, `asr`; AI evaluation |
| DEC-28 to DEC-30 | One Profile and settings page, Find my device (ring and locate), chat notifications by default | pgTAP `23_find_device`, `24_family_settings`; unit Find tests |
| DEC-31 | Swiping off a reminder everyone sees takes it off everyone's panel | pgTAP `25_tear_off`; e2e TS-10 |
| DEC-32 | Several devices per account in Find my device, with My devices and Others; laptops | pgTAP `26_device_kinds`; unit FindDevicesSection |
| DEC-33 | Chat notifications for messages already seen are marked read | pgTAP `27_seen_chat_notifications` |
| DEC-34 | First screen 249.8 to 228.7 KB gzip; faster access rules; chat opens at the newest message | `scripts/initial-size.mjs`; pgTAP `28_policy_perf`; unit useStickToBottom; checked in the browser |
| DEC-35 | Sharper AI dates and cards in English, Malay and Chinese; @AI answers from the family's events and the reminders the asker may see | Unit `aiDates`, `agenda`; AI evaluation (harder set); local check with the real AI: Dad's answer listed the weekend's events; after the final review, private reminders stay out of every answer, the asker's own included (DEC-36) |

## Final review (6 December)

A fresh reviewer read the whole branch against the plan and spec. Its verdict was "with
fixes": one critical and five important findings, plus one minor finding graded up to
important here because it fails open on location privacy. All seven were fixed with a test
that failed first (DEC-36); the suites were then run again in full. The fixes went live on
7 December: migration `20261208001100` pushed, `ai-reply` redeployed and the site rebuilt.

| Finding | Fix | Test |
| --- | --- | --- |
| C1 The alert recipient of a reminder could not leave or delete their account | Their alerts go to nobody before the member row goes | pgTAP `29_review_fixes` |
| I1 @AI could post a private reminder in the family chat | Only reminders everyone can see reach @AI | unit `agenda`; checked with the real AI |
| I2 @AI could send messages written while AI was off | Context and the quoted message are kept only after AI was switched on | unit `ai-reply` (sinceAiOn) |
| I3 Find my device kept a readable position history | 15-minute read window, a 5-minute clean-up job, deleted on switch-off and on leaving | pgTAP `29_review_fixes` |
| I4 A missed alert could reach everyone for a private reminder | An Everyone alert on a private reminder narrows to the setter, in the database and the form | pgTAP `29_review_fixes`; unit `ReminderForm` |
| I5 Photos that failed to send were lost with their caption | They return to the tray with the caption and mentions | unit `Composer` |
| M3 (graded up) An expired location share stayed readable until the Scheduler ran | Viewers read a share only before its end time | pgTAP `29_review_fixes` |

The other minor findings are recorded for v1 in the build ledger: Kuala Lumpur time for
the AI features, two members with the same first name, a torn note when Done failed offline,
the switched-off @AI wording ("a family admin"), and vault photos left in storage after
their item is deleted.

## Release criteria (M.3)

| Criterion | Status |
| --- | --- |
| Every acceptance criterion passes on the production build | Mostly. The items marked Owner are open |
| No open critical or high defect; medium defects have a decision | Pass ([tester feedback](notes/tester-feedback.md)) |
| Row-level security matrix and the privacy checks in NFR-09 and NFR-10 | Pass (`10_rls_matrix`: 16 reads and 27 writes refused; `90_grants`) |
| AI evaluation meets NFR-06 on the production model | Pass (`ilmu-mini-v3.3`) |
| Lighthouse and axe targets | Pass: live Lighthouse (mobile) accessibility 100, performance 96, LCP 2.4 s; axe has no critical issues on 5 pages |
| A family member other than the developer completes the core journeys on their own device (SC-7) | Owner |

## Security and operations checks

- **Secret scan** (first run 1 December, repeated 6 December with the same result over all history to `3dfc8b5`). gitleaks is not installed, so a script searched the full history of every branch for the exact values in the git-ignored env files. It also searched for key patterns: Supabase secret and service-role keys, Twilio, Turnstile, private keys, `sk-` and GitHub tokens. No hosted secret is in the history. Two local-only values match by design, and both differ from the hosted ones: the local registration code in the e2e helper, and the local cron secret in `supabase/seed.sql`. The secret files are not tracked.
- **Backup drill.** `supabase db dump --remote` exported the hosted schema (117 KB) and data (64 KB) to a folder outside the repository. Both were restored into a separate local database, `restore_drill`, on top of the platform schemas. The restored copy matched the live database on all 11 counts checked: users 6, families 2, members 6, messages 85, reminders 8, reminder logs 5, events 5, notifications 12, policies 22, public functions 63, and no table without row-level security. Two expected notes: pg_cron can only live in the `postgres` database, so the cron jobs come back from the migrations; and the auth triggers must be re-created after the public functions. The drill database was dropped afterwards.

## Open items for the owner

1. Run TS-23 on the live link in two browsers (Mum and Dad). The demo variables are already set.
2. On real phones (Android, and an iPhone with the app on the Home Screen): push for a reminder and an event reminder within 60 seconds, Taken from the notification, the Medication push wording, and location sharing. Also install the PWA.
3. A family member other than the developer runs the core journeys on their own phone (SC-7).
4. On the live link: a password reset (AC-1.3), scrolling up a long chat loads older messages (AC-3.5), the sharing banner on every page (AC-7.5), and a screen-reader pass (VoiceOver or TalkBack).
5. Spending limits on ILMU (and Twilio if it stays enabled) and an UptimeRobot monitor on the live link.
