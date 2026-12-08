# FamilyHub: Full Specification

This is Part 1 of the specification: product definition, functional requirements and interface design (sections A to F). Part 2, in the next tab, holds the technical design and delivery plan (G to N). Both describe the current scope: Home as the family chat, Reminders, a shared calendar with AI quick-add, location sharing, an AI assistant that suggests plans from the chat, notifications, and Profile and Settings.

## Document Conventions

**Audience.** A small development team, or one developer, who must plan, design, build and test FamilyHub without guessing what the owner intended. Sections A to C define the product, D to F define behaviour and interface, G to I are the technical design, J to L set quality and operational requirements, and M and N cover testing and delivery. A review of this document's own consistency is at the end of Part 2.

**Releases.** v0 is the build described in this specification: one GitHub repository with a live link, where every function works. There are no feature phases within v0, and section N describes its build phases. v1 is the real-life implementation that follows v0 (see B.5 and B.6).

**Wording.** MUST means required for v0. SHOULD means desirable and may be dropped following the cut line in B.5.

| Prefix | Meaning |
| --- | --- |
| FR-nnn | Functional requirement |
| AC-n.n | Acceptance criterion; AC-4.2 is the second criterion of feature D.4 |
| NFR-nn | Non-functional requirement |
| A-nn | Assumption made because the owner has not specified the point |
| Q-nn | Open question the owner should answer |
| TS-nn | Test scenario |

**Glossary**

| Term | Meaning |
| --- | --- |
| Family | The shared workspace. Every record belongs to exactly one family. |
| Member | Any signed-in person who belongs to a family. All members have the same rights; there is no admin. |
| Chat | The family group chat. It is the Home page. |
| Pinned message | A chat message that stays at the top of the chat. Any member can pin up to 3. |
| Reminder | Something a member should remember, for themselves or another member, with a date and time and optional repeat. An errand such as Buy milk is an ordinary reminder that is ticked off with Done. |
| Occurrence | One scheduled instance of a reminder, with a status (pending, done, skipped, missed). The interface labels done as Taken for medication. |
| Visibility | Who can see a reminder: Only us (the person it is for and the person who set it) or Everyone. |
| Alert recipient | The member, or everyone, who is told when an occurrence is missed. |
| AI assistant | The service that reads the chat and offers suggestions. It never creates anything on its own. |
| Suggestion card | A card under a chat message offering to add a calendar event or a reminder. |
| Quick-add | The calendar box where a member types a sentence and the AI turns it into an event. |
| Preview | A card that states in words what the AI understood, with Add, Edit and Cancel. |
| Notification | A message delivered in the app (the notification centre) or by Web Push. |
| Dashboard | The first item in the left sidebar. It lists upcoming events and reminders together (Today and the next 7 days) and holds the reminder tabs. |

## A. Product Overview

### A.1 Name and Description

**FamilyHub** is a private web application, installable as a PWA, for one family. Its Home page is the family chat. Around it are reminders, a shared calendar that can add events from a typed sentence, opt-in location sharing, and an AI assistant that reads the chat and offers to turn plans into reminders and calendar events. It runs in any modern browser, is designed phone-first, and is usable by family members of very different ages and technical confidence.

**Tagline:** One Family. One Place. Everything Organised.

### A.2 Vision and Objectives

**Vision:** make everyday family life more connected, organised and manageable through a simple and accessible digital platform.

| ID | Objective | Measure |
| --- | --- | --- |
| O1 | Fast setup | A new family is created and a second member has joined in 3 minutes or less |
| O2 | One place for talk | A chat message reaches every member within 2 seconds, and a pinned message stays at the top of the chat until someone unpins it |
| O3 | Reliable reminders | At least 95% of reminders are delivered within 60 seconds of the scheduled time in testing |
| O4 | Plans are not lost | At least 16 of 20 test chat snippets produce the right suggestion, and at most 2 of 20 casual messages produce a false one |
| O5 | Safe sharing | Zero unauthorised cross-family or cross-member reads in security tests |

### A.3 Background and Problem Statement

Families stay in touch through group chats, paper notes and separate apps, and each tool handles only part of family life. Plans and requests made in passing ('dinner this Sunday', 'help to buy milk later') are never turned into a calendar entry or a reminder. Parents carry most of the coordination effort, students living away from home cannot easily follow family life, and older relatives who take regular medication depend on their own memory.

**Core problem:** there is no single, easy-to-use private place where a family can talk, plan the week and remember what matters, with plans captured from everyday conversation.

### A.4 Problems the Application Solves

| Problem | How FamilyHub addresses it |
| --- | --- |
| Important messages get buried in chat history | Any member can pin a message to the top of the chat (D.3) |
| Plans and requests in casual talk are forgotten | The AI assistant offers to add them to the calendar or to reminders (D.6) |
| Nobody knows what needs buying or whether it was bought | A reminder such as Buy milk can be set for someone, shared with everyone and ticked off (D.4) |
| A parent forgets a dose or an appointment | Reminders with Done, Skip and Missed tracking, and alerts to chosen family members (D.4) |
| Family events clash or are forgotten | Shared calendar with participants and reminders (D.5) |
| Children cannot tell how parents are doing without nagging | Opt-in location sharing (D.7) |
| Several apps for several needs | One chat-based home page with reminders in the sidebar (D.3) |

### A.5 Proposed Solution

One family workspace whose home page is the chat. The AI assistant listens to the chat and offers suggestion cards; reminders and the calendar are where the plans end up.

```mermaid
flowchart LR
  Home[Home: family chat] --> AI[AI assistant]
  AI -->|suggestion card| Cal[Calendar]
  AI -->|suggestion card| Rem[Reminders]
  Rem --> Side[Reminders panel on Home]
  Home --> Pin[Pinned messages]
  Notify[Notifications] -.-> Home
  Notify -.-> Rem
  Notify -.-> Cal
  Loc[Location sharing] --- Home
```

### A.6 Unique Value Proposition

1. **Talk that turns into plans.** The AI assistant spots plans and requests in the chat and offers to save them; a person always confirms.
2. **A familiar home page.** The home page is a chat, which everyone already knows, with reminders always in view.
3. **Reminders that care for each other.** A member can set a reminder for someone else, be told if it is missed, and share it with the whole family.
4. **A calendar you can talk to.** Type a sentence and the event is added, with Undo.
5. **Private by default.** Reminders are private unless their creator chooses Everyone, and location is shared only by choice.

### A.7 Target Audience and Personas

| Persona | Context | Goals | Frustrations | Key features |
| --- | --- | --- | --- | --- |
| **The Organiser**, parent aged 40 to 55 | Works full time and runs the household | Announce plans, keep the calendar and reminders in sync, never miss an appointment | Chasing people through chat; being the only one who remembers | Chat, AI suggestions, calendar, reminders |
| **The Student Away from Home**, aged 18 to 25 | Studies in another city | Follow family life, set a reminder for a parent, share location when travelling home | Not knowing what is happening at home | Chat, reminders set for others, location sharing |
| **The Elder**, aged 60 or over | Takes regular medication, limited technical confidence | Read and answer the chat, remember doses without help, feel in control of what others see | Small text, complicated apps, feeling monitored | Chat, reminders, large text mode |

Secondary users: extended family members and families spread across several households (multi-household support is a future enhancement).

### A.8 Expected Benefits and Success Criteria

| ID | Criterion | Measure | Verified by |
| --- | --- | --- | --- |
| SC-1 | A family space can be created and shared | Register, create family, second member joins in 3 minutes or less without help | Timed usability test with two people |
| SC-2 | Chat and pinned messages work | A message appears for other members within 2 seconds; a pinned message stays at the top of the chat | Two-device test |
| SC-3 | Reminders can be set and acknowledged | Delivered within 60 seconds in 95% of test runs; Done or Missed visible to the person who set it, and to everyone when set to Everyone | Scheduled test run over 3 days |
| SC-4 | Events can be created and viewed | Month, week and agenda views show a created event correctly | End-to-end tests |
| SC-5 | Reminders can be shared and ticked off | A reminder such as Buy milk set to Everyone appears on another phone within 2 seconds, and its tick shows who did it and when | Two-device test |
| SC-6 | AI quick-add and chat suggestions work | At least 18 of 20 test sentences give the right preview; at least 16 of 20 chat snippets give the right suggestion and at most 2 of 20 casual messages give a false one | Test sets |
| SC-7 | Real-world use | At least one family member other than the developer uses the deployed app on their own device on 5 or more separate days | Usage records, plus one screenshot, quote or photo kept as proof for the submission |

### A.9 Assumptions and Open Questions

| ID | Assumption |
| --- | --- |
| A-01 | One developer, one week, free-tier hosting and services. The AI service is pay-per-use, so it has caps. SMS codes are not used in v0 (DEC-20). |
| A-02 | Users have a smartphone or computer with a current browser. Older users may need help with first-time setup. |
| A-03 | A user belongs to exactly one family in v0. |
| A-04 | Members register with an email address and a password (DEC-20: no phone number in v0). An older relative can have the account created for them by a family member sitting beside them. |
| A-05 | Primary region is Malaysia: default time zone Asia/Kuala\_Lumpur; the v0 interface is in English only. |
| A-06 | Web Push is the main reminder channel. When push is unavailable, reminders and missed alerts still appear in the in-app notification centre. |
| A-07 | Free-tier quotas are sufficient for fewer than 50 families (about 500 users). |
| A-08 | Location is the last known browser position, updated only while the app is open. There is no background tracking. |
| A-09 | Superseded by DEC-21: v0 has voice messages and a family photo album. Avatars are still colours with initials, or emojis. |
| A-10 | FamilyHub is a reminder aid, not a medical device. It does not validate clinical information. |
| A-11 | Verification (an email link) is required before the user can create or join a family. |
| A-12 | A family has at most 20 members. |
| A-13 | There is no admin role. Any member can invite, pin messages and change the family name and avatar. Members can only leave on their own; no member can remove another. |
| A-14 | The chat is text only, with 12 months of history. FamilyHub cannot read a WhatsApp group; the AI works only on messages sent inside the app. |
| A-15 | AI suggestions are on by default for the family chat and only suggest: nothing is created until a member taps. |
| A-16 | Sessions refresh until the member logs out. An inactivity timeout (30 days) is a paid-plan feature of the auth provider and is deferred to v1. There is no field-level encryption beyond transport encryption and the hosting platforms' encryption at rest. |
| A-17 | v0 is a public GitHub repository with a live link on free-tier hosting, built in one week (commits made between 1 and 7 December) and tested by a real family member. No secret key is ever committed. The real-life implementation is v1. |
| A-18 | Reminders are delivered in the app (the notification centre) and by Web Push only. There is no email, SMS or chat-app fallback for reminders. |
| A-19 | v0 sends no SMS (DEC-20), so no paid SMS provider is needed. Adding and verifying a phone number in Settings is a v1 feature; it will need an SMS provider configured in Supabase Auth (for example Twilio), rate limits and a CAPTCHA to keep the cost under control. |
| A-20 | Shopping is not a separate feature. An errand such as Buy milk is an ordinary reminder that is ticked off with Done. |
| A-21 | v0 is for the owner's own family. Sign-up needs a registration code set by the owner, or a valid family invite code, so strangers cannot create accounts. The live link and the repository stay public because the host needs them, and a reviewer sees the app through the demo accounts. |

**Decisions from the owner**

| ID | Decision |
| --- | --- |
| DEC-01 | The product name is FamilyHub. |
| DEC-02 | Home is the family chat. There is no announcement function: a member pins a message when it needs to stay visible. |
| DEC-03 | The family chat lives inside the app. |
| DEC-04 | There is no shopping category or list inside Reminders. A reminder such as Buy milk is ticked off when done. |
| DEC-05 | AI suggestions are on by default. |
| DEC-06 | AI-created events are confirmed before saving. A member can switch on adding without asking in Settings, and is then notified of each event. |
| DEC-07 | A member cannot remove another member. |
| DEC-08 | Members register with an email address. A phone number was originally required as well; DEC-20 moves it to v1. |
| DEC-09 | A user belongs to one family only. |
| DEC-10 | Due and missed reminders arrive as notifications inside the FamilyHub app (and by Web Push). There is no chat-app, email or SMS fallback. |
| DEC-11 | No legal-review question is needed at this stage. |
| DEC-12 | The GitHub repository is public, because the host checks the commits made between 1 and 7 December. No secret key is committed. |
| DEC-13 | The content of v1 is set by the specification author (B.6) and can be revised after the v0 test. |
| DEC-14 | The left-sidebar Reminders item becomes a Dashboard that shows upcoming events and reminders (D.4, F.2). |
| DEC-15 | v0 is for the owner's own family. Sign-up needs a registration code or a valid family invite code; the live link and repository stay public because the host needs them, and reviewers use demo accounts. |
| DEC-16 | Never planned, now or in the future: to-do lists, chores, projects and task assignment; an admin role; medical advice, dosage recommendations, drug-interaction checks and integration with healthcare systems or pharmacies; hidden, compulsory or background location tracking and location history (B.4). |

**Resolved questions**

| ID | Question | Resolution |
| --- | --- | --- |
| Q-01 | An app named FamilyHub already exists (an iPhone family organiser from FamilyHub.ai). Keep the name? | Kept for v0 (DEC-17); the repository is named `familyhub`; reviewed again before v1 |
| Q-02 | Due and missed reminders arrive only as in-app notifications and Web Push. Acceptable for v0? | Yes (DEC-10, DEC-18); Settings explains that reminders can arrive late when push is off |

| ID | Decision |
| --- | --- |
| DEC-17 | The product keeps the name FamilyHub for v0, and the repository is `familyhub`. |
| DEC-18 | In-app notifications and Web Push are the only reminder channels in v0 (confirms DEC-10). |
| DEC-19 | Where the hosted platforms cannot enforce a rule as first written (per-account login lockout, SMS codes per number per day, five wrong SMS codes, session inactivity timeout, custom response headers on GitHub Pages), the requirement states what v0 enforces and the rest moves to v1. See the review table at the end of Part 2. |
| DEC-20 | v0 collects no phone number. Sign-up, verification, login and password reset use the email address only; the SMS code is dropped. Reason: every SMS costs money, and a Twilio trial only sends to numbers verified by hand, so testers could not finish sign-up. The registration or invite code, email verification and the CAPTCHA still gate access. Adding and verifying a phone number in Settings (and logging in or resetting with it) is a v1 feature; profiles.phone and the phone-change trigger stay for it. |
| DEC-21 | On 2 December the owner added to v0: a white background with a macaron pastel palette; Home reminders as tickable sticky notes that can be swiped (or tapped) off the panel, which hides that one occurrence on that device only; a resizable reminders panel; no See all link on Home (the Dashboard stays in the sidebar); chat replies, copy, translate, star and emoji reactions; Sending / Sent / Seen ticks from the members' read markers; a hover menu on PC and a long press on phones in place of the three-dot button; voice messages (up to 2 minutes, private Storage bucket per family); speak to type with the browser's own speech recognition; and a shared family album (photos shrunk in the browser to 2048 px, private bucket, up to 1,000 photos). Translate sends only the chosen message to the AI service, at most 50 a day per member. This supersedes A-09 and the photo, voice and reaction items in B.4. Known gap: files of messages removed by retention, the demo reset or a deleted family stay in Storage until a clean-up job is added (v1). |
| DEC-22 | On 2 December the owner added @mentions: typing @ in the chat offers the family members; a mentioned member always gets an in-app notification and a push (even with chat alerts off or muted, but not in quiet hours). When a new message asks where a mentioned or named member is ("@Dad, where are you?", "kat mana", "在哪里"), the AI assistant posts a card asking that member, in words, whether they want to share their location with the asker. Only that member can answer; Share opens the usual Start sharing step with the asker ticked (FR-078/079 still apply), and nothing is shared automatically. The card needs AI suggestions switched on; if the model misses the question, an @mention plus a where-are-you phrase still raises it. Location requests do not count against the hourly card limit. |
| DEC-23 | On 2 December the owner asked for: macaron blue as the default look, with a colour theme each member picks in Settings (blue, rose, mint, lavender, peach, lemon), saved on the account; a location answer posted in the chat, so the AI asks the mentioned member "Share the location?" with their address on one line (looked up with OpenStreetMap Nominatim only once the member allows location), and Share posts a location message as a reply with an Open in Maps link; photos in the chat (shrunk in the browser, private chat-photo bucket, optional caption) that any member can add to the album; album folders that any member can create, rename, delete (photos stay) and sort photos into; no coloured focus outline on the chat box (its border darkens instead) and a thin blue line on other fields; and no padding between the reminders panel and the window edge. |
| DEC-24 | On 2 December the owner asked for: WhatsApp-style bubbles (time inside the last line, a small tail, tighter padding); a message I delete leaves my own chat, while other members still see Message deleted (this changes FR-026); and voice to text. Voice messages are transcribed with ILMU speech recognition (ilmu-asr-v4.2): automatically while AI suggestions are on, so chat suggestions, location requests and translation work on voice notes as on typed text, and otherwise only when a member taps Convert to text (50 a day). The transcript is written by the server only. The weekday guard also now puts a lone weekday ("this Saturday") on its first occurrence unless the text gives a date or says next week. |
| DEC-25 | On 2 December the owner asked for: (1) no category on reminders (the field is gone from the form; an existing reminder keeps its stored category, so a Medication one still says Taken; the medication notices went with it); (2) no pop-up after an action (saved, added, done, copied and so on): the change shows on screen instead. Undo pop-ups went too. Errors still appear, and so does a push that arrives while the app is open; (3) no Add reminder button on Home (reminders are added from the Dashboard); (4) no tick box on the sticky notes: swiping a note away (or its tear-off button) takes it off the panel, and on your own reminder that is due it also records Done (Taken), so the family sees it was handled; (5) the chat assistant treats wants, needs and things running out as reminders ("I want some eggs!" gives Buy eggs), and reads voice-note transcripts allowing for small mistakes; (6) a voice note that repeats an earlier, already-checked request now gets its card: the card moves to the newest message that repeats it instead of being dropped; (7) @AI in the chat (offered first in the @ list) asks FamilyHub AI: the request, the message it replies to and the 12 messages before it go to the AI service, and the answer is posted as a FamilyHub AI reply (plain text, at most 1,000 characters), and the asker is notified. It needs AI suggestions switched on (otherwise it says so without calling the AI), allows 30 a day per member and 100 per family, and its answers never become suggestion cards. Members cannot post as the assistant; (8) a + button at the left of the chat box opens Photos & videos and Camera. Videos are sent as recorded, up to 50 MB, with a poster made in the browser, in a private chat-video bucket, and play in the bubble. Videos cannot be added to the album in v0; (9) a shared family map of saved places (home, school, Grandma's) on the Location page: any member adds one by tapping the map, searching an address (OpenStreetMap Nominatim, only the typed words are sent) or using where they are now, with a name, an icon and a note, and any member can change or remove it. Up to 100 places; (10) a Family database in the sidebar for IC, passport, bank account, login and other details. Each item is Only me by default or shared with everyone in the family, and only its owner changes or removes it. The details are encrypted in the database (pgcrypto AES-256) with a key created inside Supabase Vault; clients cannot read the encrypted column, details are returned one item at a time to those allowed, opening someone else's shared item is recorded and shown to its owner, shown details hide after a minute or when the app goes to the background, and they are never sent to the AI service. A member who leaves takes their items with them. The public demo accounts cannot save items. Card PINs, CVV codes and one-time codes are not asked for, and the page says not to store them. |
| DEC-26 | On 3 December the owner asked for: (1) on phones, no gap between the chat box and the tab bar, and a page that cannot be dragged: Home is exactly one screen tall with the tab bar in the flow; (2) the phone Reminders strip folds away from its header, remembered on the device; (3) events added by the AI look like events added by hand: they take the event form's default category (Family) instead of Other (earlier card events were moved over), and the month view draws every event as dot, time and title; (4) a filter on Family places by kind, with counts, for the list and the map; (5) up to 6 photos on each Family database item, shrunk in the browser, in a private family-vault bucket whose access follows the item (owner only, or the family when shared; only the owner adds or removes them), shown only after the item is opened, through one-minute links; (6) the AI suggests adding a place to the family map when a new message recommends one with its address or area, including what is said in a video: videos are transcribed like voice notes while AI suggestions are on (videos over 24 MB are not sent; their caption still is). The card's name and address must both be in the text; Add to places looks the address up and opens the place form filled in, and the card is marked accepted when the place is saved. |
| DEC-27 | On 3 December the owner asked for: any member may delete a reminder that everyone can see and that alerts everyone (changing it stays with its setter and the member it is for); and better judgement from the chat assistant. A message that asks @AI is answered by FamilyHub AI and never becomes a suggestion card, even from details inside it; a reminder card needs words in its message that ask for something to be done or say something is needed (English, Malay and Chinese); wishes, praise and pleasantries with a time in them are not plans or tasks; and a card's time is dropped when the message gives none (FR-062). |
| DEC-28 | On 4 December the owner removed duplicate ways in: the avatar in the top bar opens Profile and settings directly (one page, Profile first; no menu), the family picture and name open the family's settings, and Settings and Profile left the website sidebar and the phone More menu. Log out stays in Account. |
| DEC-29 | On 4 December the owner asked for Find my device, as ring and locate. A member switches it on per device (Profile and settings, Notifications, on a device with notifications on); switching it on asks for location once, and switching it off forgets the device's place. Family members see each findable device with where it was last seen (saved while FamilyHub is open on it and location is already allowed, at most every 15 minutes) and can tap Make it ring: the find-device Edge Function sends a push at once (at most 6 asks per member per 10 minutes). With FamilyHub open on the device, it shows a full-screen alarm (Web Audio, vibration) until stopped and sends back where it is; with the app closed, the notification stays on screen until tapped, which opens the app and rings. Limits of a web app: a device that is off, offline or without notifications cannot be reached, and with the app closed the phone plays only its normal notification sound. |
| DEC-30 | On 4 December the owner asked for: chat messages to notify by default (this changes FR-093; existing members were switched on, and muting still works); two settings pages, Family settings from the family picture (name and picture, members and invites, the family colour theme and AI suggestions) and My settings from the avatar (profile, notifications, appearance with avatar colour and text size, language, account, privacy), the colour theme now being one choice for the whole family; a simpler Location page, with Share location beside Add place (its explanation moved into the share sheet), the place filter above the map (it is also shown on phones), who is sharing listed under the map, and Find a device at the bottom; and Find my device by account: each member's login email (for example their Gmail) is shown to the family, devices are listed under it and can be searched, Register this device switches notifications and Find my device on in one step, and a link points Android owners to Google's Find Hub for phones that are off or have no FamilyHub. |
| DEC-31 | On 4 December the owner asked that swiping off the sticky note of a reminder everyone can see takes it off every member's Home panel, live (stored per occurrence in reminder_tear_offs, kept 9 days). Private reminders still come off only on the device that swiped them, and swiping your own due reminder still records Done. The reminder, its alerts and the Dashboard are unchanged; the next occurrence is a new note. |
| DEC-32 | On 4 December the owner asked for the Location map to sit above the place filter, and for Find my device to handle several devices per account with a filter. The place filter now sits under the map, right above the list it filters. One account can register several devices (a phone, a tablet, a laptop; up to the 5-device limit of FR-091), each from that device with Register this device; each keeps its kind (phone, tablet, computer) and a name the owner can change, kept when the browser registers again. Find a device can show All, My devices or Others; from any device the owner can rename, stop finding, or let the family find their other devices that already get notifications. Laptops work in Chrome, Edge, Firefox and Safari, ringing only while awake with the browser running, with a place from Wi-Fi. |
| DEC-33 | On 4 December the owner asked that a chat message they have already seen no longer shows as unread in Notifications. When the chat is marked read up to a message (Home open and visible, scrolled to the newest messages, on any of the member's devices), its chat notice, a plain message or a mention, is marked read too; reminder and event notices are left alone. Notices for messages already read before the change were marked read once. |
| DEC-34 | On 6 December the owner asked to polish and optimise. First-screen JavaScript went from 249.8 KB to 228.7 KB gzip (NFR-02 budget 250 KB): zod left the first screen (the chat message check is plain code; the repeat-rule schema moved to its own file), and date-fns/date-fns-tz were replaced on the first screen by small helpers on the built-in Intl (_shared/tz.ts), tested against date-fns-tz across 12 zones for two years; a wall time repeated when clocks go back resolves to its first occurrence. Database: every auth.uid() and my_family_id() in an access rule is wrapped in (select ...) so it runs once per query, not per row; trigger functions cannot be called from the API; replies and stars are indexed by message. The chat opens at the newest message and stays there while photos and videos load, until the reader scrolls up. Phone polish: Dashboard reminder tabs scroll in one row, an empty Done section is hidden, and Family database buttons fit one row. |
| DEC-35 | On 6 December the owner asked to improve the AI. Sharper suggestions: the server now works out dates the words state itself (_shared/ai/dates.ts): today, tomorrow, the day after tomorrow, written dates ("11 December", "17 Dis", "15/12", "12月25日", "the 13th"), "the last Friday of December", and Malay and Chinese weekdays, with "next week", "下星期" and "minggu depan" meaning the following week; a written date wins over a weekday next to it. Cards are grounded in Chinese by character pairs and titled in the message's language; no card for what is already done, not needed or called off; an event needs a day in the words (a clock time or "later" outside a pleasantry counts as today); a reply agreeing to a task ("ok I'll do it") stands for the request before it. A harder test set (10 quick-add, 15 snippets, 12 casual, in English, Malay and Chinese) went from 7/10, 10/15 and 2 false cards to 10/10, 15/15 and 0, with the original sets unchanged or better. @AI knows the family: each @AI request also sends the family's events and the reminders everyone can see for the next 31 days, as short items (private reminders, even the asker's own, stay out, because the answer is posted to the whole family: changed after the final review); the AI answers plans from them and says when something is not in the calendar. The privacy texts say so. |
| DEC-36 | On 6 December the final whole-branch review (plan Task 31) found, and these were fixed with tests that failed first: a member who was the chosen alert recipient of any reminder could not leave the family or delete their account (the alert now goes to nobody when they leave); @AI could repeat a private reminder in the family chat (only reminders everyone can see are sent now) and could send messages written while AI was off (FR-075, now filtered); Find my device kept every answer's position, readable by the family (members read only the last 15 minutes, older answers are deleted every 5 minutes, and switching a device off or leaving deletes them); a missed-reminder alert could reach everyone for a reminder only two people may see (an Everyone alert on a private reminder narrows to the person who set it, in the database and in the form); a location share past its end stays unreadable even before the Scheduler removes it; and photos and videos that could not be sent come back to the tray with their caption and mentions. |
| DEC-37 | On 7 December, at the owner's request, Home's Reminders panel no longer has an Upcoming section: it shows Today and Family. A member's reminders for the coming days stay on the Dashboard; the phone strip above the chat still shows the next three. |
| DEC-38 | On 7 December the five smaller findings left from the final review were fixed, each with a test that failed first: the AI works in the time zone of the member it answers (the asker for @AI, the sender for chat cards) instead of Kuala Lumpur for everyone; @AI's answer while AI is off says any member can switch it on and where, not "a family admin"; a member's own due note no longer disappears when recording Done fails (for example offline); members who share a first name are told apart on AI cards and in location requests (the full name is used for them); and a shared Family database item's photos can be seen only for half an hour after opening the item, which records the opening, while the photos of items that are gone (deleted, or their owner left) are removed from storage by a job every 10 minutes. Editing who a reminder is for is now saved too. |
| DEC-39 | Swiping away your own note records Done (Taken for Medication) whenever it is on Today, not only once it is due. Before, a note swiped away before the Scheduler had logged it was only hidden; the Scheduler then logged it, and 30 minutes later the rest of the family saw Missed. The app now saves the Done itself for an occurrence with no log yet (from a day before to a day after it), and the Scheduler's later log for it changes nothing and sends no alert. The Dashboard's Done button works the same way. |
| DEC-40 | No page goes white. Each release replaces the page files (their names carry a hash) and the offline cache drops the old ones, so a tab opened before a release could not load a page it had not opened yet, and the whole app went blank until a manual refresh. Now the app reloads itself once to pick up the new release and opens the page. If loading still fails within 30 seconds, or a page fails for any other reason, the page shows "Something went wrong" with Reload and Go to Home, and the navigation stays usable. |
| DEC-41 | Photos in any format the browser can open can be added to the chat, the album and the Family database, and iPhone photos (HEIC/HEIF) work in every browser, not only Safari: where the browser cannot open them they are converted in the page (heic-to, its CSP build) before being shrunk to JPEG as before. The file pickers also offer .heic and .heif files on systems that give them no type. The converter (about 0.8 MB compressed) is fetched only when such a photo is picked and is not kept for offline use; it runs in a worker, so the content security policy allows blob: workers. |
| DEC-42 | AI cards are not suggested from a message telling someone not to do something ("Dun take my cats", "Jangan ambil kucing saya", "别拿我的猫") or from a question that only offers to do something ("Need to fetch you?", "Want me to buy bread?"); "don't forget" still asks for a task, and an offer accepted in a later message ("Yes please") gives the card then. Both the AI instructions and the server checks say so: a reminder must come from words outside any "don't …" clause. |
| DEC-43 | On the Location page the list of saved family places folds away under its "Saved places (N)" heading, below the map, which still shows every place. The choice is remembered on the device; the list starts open, and tapping a place on the map opens it at that place. |
| DEC-44 | The "Sharing your location with N people" banner is gone. While you share your location, the Location item in the navigation (the phone tab bar and the side bar) carries a small red "Sharing" tag in white text, and screen readers hear "Location, sharing your location". Who can see you and Stop sharing stay on the Location page. The pinned messages bar is shorter: each pinned message row is 32 px high instead of 44 px. |
| DEC-45 | Family space: a drop-in voice and video room for the family, opened from the headphones button at the top right of the header, which shows how many people are in it (with their faces on wider screens). Anyone in the family can join or leave at any time; nobody is rung. Voice is on when you join; each person can mute, turn their camera on or off, and leave, and the room shows who is in it, who is muted and who is speaking. The call lives in the app shell, so it carries on while you move between pages, and a small "In family space" pill lets you go back in or leave. It is a WebRTC mesh (each person connects to each other person; fine for about 6 people at once). On joining, the space-ice function gives a signed-in member the network servers: public STUN (Cloudflare, Google) and, when one is set up, a TURN relay, either Cloudflare TURN (short-lived credentials minted per join from CF_TURN_KEY_ID and CF_TURN_KEY_API_TOKEN) or any TURN server (TURN_URLS, TURN_USERNAME, TURN_CREDENTIAL). Presence and the connection messages go over a private Realtime topic space:<family id>, which only members of that family can listen to or send on; members still cannot send on family:<id>. Without a relay, members on mobile data or behind some routers cannot reach each other directly (first reported on the live site); the room then says who it couldn't connect to and why. Limits: iPhone and iPad pause the camera, and may pause the microphone, while FamilyHub is in the background; desktop browsers and Android keep the call going. Microphone and camera problems (blocked, missing, in use by another app, browser not supported) each get a plain message, and a failed camera leaves voice on. The call code loads only when the room is opened. |
| DEC-46 | Add place takes a place shared from Google Maps, so shops and restaurants that the address search does not know can be added by name. In Google Maps the member taps Share on the place, copies it and pastes it into the Add place search box: the name, the full address and the pin are filled in and the New place form opens. A long Google Maps link is read in the app; a short maps.app.goo.gl link is followed by the place-link Edge Function, for signed-in members only, to Google Maps hosts only (at most 4 redirects, reading only the redirect address; nothing is stored). If the link gives no point, the address is looked up instead; if that also fails, the form waits for a tap on the map, with the name and address kept. |
| DEC-47 | Album photo actions. Opening a photo in the album shows a row of labelled buttons: Reply in chat, Forward to chat, Share (where the browser can share files, as on phones), Download, and for the person who added the photo also Edit and Delete (Delete is no longer a bare bin icon; it still asks first). Reply in chat opens Home with the photo waiting in the chat box, ready for a message; it is sent as a normal chat photo. Forward to chat posts the photo to the family chat at once, with no text, and says "Sent to the family chat." under the buttons. The chat gets its own copy of the files, so deleting either never breaks the other. Download saves the full photo as familyhub-<date added>-<id>.jpg; Share opens the device share sheet with that file. Edit turns the photo in quarter turns and crops it with a box that is dragged by its middle or its corners (or moved and resized with the arrow keys); Save stores the result as the photo, shrunk like a new upload (JPEG, at most 2048 px, thumbnail 480 px), keeping its caption, folder and date. Saving goes through replace_album_photo, which only the uploader can call and which checks the new files are uploaded; the old files are then removed. The editor loads only when Edit is tapped. |
| DEC-48 | Tearing off your own sticky note records Done on the server too (tear_off_reminder), not only in the app: when the person a family-visible reminder is for tears its note off, the occurrence becomes Done (Done, late, when it was already Missed that day; a Done log made early when it is not due yet, as in DEC-39). So the Dashboard and the rest of the family agree with Home even when the phone still runs a copy of the app loaded before DEC-39. Anyone else tearing the note off still only hides it. Notes their own person had torn off in the last day that were still Pending or Missed were set to Done when this was released. |
| DEC-49 | The Dashboard puts its filter right under the header: Mine, Family and History (the "Set by me for others" tab is gone). The filter decides what Today shows: Mine shows today's events with the reminders for you; Family shows today's events with the reminders for other members, including ones you set for them; History shows the history list (newest first) in place of Today. A note swiped off on Home is left out of Today, as on Home. Below it, "Upcoming events (next 7 days)" lists only events from tomorrow to a week ahead, no reminders. The Done section stays at the bottom. |
| DEC-50 | No AI reminder card for an action with nothing to act on. "Take..with yun yun" leaves out what to take (it means a meal or time together), so it is not a task: a reminder titled only by a verb and who it is with ("Take with Yun Yun", "Makan dengan …"), or coming from a message whose verb trails off into "with …" ("Take.. with", "Take… with"), is dropped. A task that says what to do still gets its card ("Take the cake to Gran with Adam", "Please take Yun Yun to the dentist"). |
| DEC-51 | A dismissed AI card (event, reminder or place) leaves the chat for everyone: nothing is left under the message, where it used to say "Dismissed by …". Accepted cards still say who added them, and location requests still say whether the location was shared or declined. |
| DEC-52 | A Google Maps link alone also fills in Add place (DEC-46). An iPhone share link (maps.app.goo.gl/…?g_st=ic) leads to a page that names the place and its address but gives no point, and Google finds the point only in the browser. The name and the address are now read from the link apart, and the address is looked up, so the pin lands on the street; Move the pin places it exactly. A place card from the chat that is only a Google Maps link asks "Add this Google Maps place to the family places?" and opens Add place the same way. |
| DEC-53 | Deleting chat messages. A message its own author deletes leaves the chat for everyone, with nothing left in its place (before, others saw "Message deleted"). Any member can also delete someone else's message: everyone then sees "Message deleted by <name>" ("by you" for the one who did it). The confirm text says which will happen. The message records who deleted it (chat_messages.deleted_by; messages deleted before this were all deleted by their authors). The photo, voice note or video goes too: any member may remove a chat file of the family that no message refers to any more. System lines cannot be deleted. |
| DEC-54 | A Google Maps link in the chat always gets an "Add to places" card, whether or not the AI suggests anything (before, a bare link got a card only when the model chose to make one). The card is made from the link itself: its name, its address when the link has one, and the link, so Add place finds the pin from it. It is made even when AI suggestions have hit their daily or hourly limit, and not for a place the family already saved. A message that only asks the AI (@AI) gets no link card. |
| DEC-55 | A message that asks for a reminder in so many words ("Add reminder me daily exercise", "Reminder: dentist for Adam") gets the AI reminder card. Before, the check that a message asks for something to be done knew "remind" but not "reminder", so the card the AI offered was dropped. |
| DEC-56 | Editing chat messages. The author can edit the words of their own typed message, or add, change or remove the caption of their photo or video (Edit in the message menu). Voice notes, locations, FamilyHub AI answers and system lines cannot be edited, and nobody edits someone else's message. A typed message cannot be emptied (delete it instead); the 1000 character limit holds. Everyone sees "edited" beside the time (chat_messages.edited_at). The new words get the AI check again, so a fixed request still gets its card; cards from the old words stay until dismissed. Mentions stay as they were sent: an @mention added in an edit does not notify. |
| DEC-57 | A wider AI test set from how families really write (tests/ai/real-snippets.json, 32 cases; real-casual.json, 25 messages that must get no card): typos, "Add reminder …", Malay, Chinese and short threads. It found and fixed: an answer to a question ("what to buy?" "Eggs and bread") is a task; a card citing a message without its words moves to the later message that has them; a bare "20th" after "19 Dec" is 20 Dec, while a bare ordinal with no month named ("5th birthday") is not a date; a title stays in the language of the message ("Mum i need new school shoes" gives "Buy school shoes", not Malay). Targets: real-snippets at least 18 of 32, real-casual at most 1 false card. |
| DEC-58 | The demo family can use the Family database (replaces the demo refusal of DEC-25), so visitors can try it. The page warns that anyone who logs in to the demo can see what is shared and that it is wiped every night, so only made-up details belong there. The nightly reset (reset_demo_family) deletes every item in the demo family, its photos queued for removal, and adds three made-up samples: Home Wi-Fi (shared, by Mum), Savings account (Only me, Mum) and Kid's passport (shared, by Dad). |
| DEC-59 | Email screens say the message may be in the Junk or Spam folder: the confirm-your-email page, the password reset "sent" note and the change-email note. |
| DEC-60 | AI cards can repeat a request the family made before (refines FR-073). A card is skipped only when this conversation already handled it: the same message already has it, a card with the same kind, title and date was accepted or dismissed for a message still among the ones the AI reads, or a reminder with the same title was set up since the first of those messages. An event already on the calendar on that date still gets no card, and a still-open card moves under the new message instead of repeating. Stored keys now end with the message id; older day-scoped keys are read the same way. |
| DEC-61 | The limit of 5 AI cards per family per hour (FR-073) counts only event and reminder cards still waiting for an answer. Cards the family already accepted or dismissed, location requests (as DEC-22 says) and place cards no longer use it up, so a family actively adding cards is not cut off. |
| DEC-62 | On 8 December the owner found that a reminder for tomorrow showed nowhere on a computer (DEC-37 took Upcoming off Home, DEC-49 kept reminders off the Dashboard's next 7 days). Now the Dashboard's "Next 7 days" lists events and reminders together, following the Mine/Family filter (History shows Mine), and replaces DEC-49's events-only list; Home's Reminders panel has a "Next 7 days (n)" section with your own coming reminders. Both sections fold open or closed from their heading, and the choice is remembered on the device: the Dashboard's starts open, Home's starts folded. A reminder or event that is not today shows its day with the time. |
| DEC-63 | Find my device on computers, and removing devices. A computer's browser plays the app's alarm only after someone has tapped or typed on the page, so a desktop left open did not ring. Now the Find my device notification always shows, with its sound, even when FamilyHub is open on screen, and on a findable device the first tap or key press anywhere in FamilyHub unlocks the alarm so a later ring sounds at once. In Find my device, each of my own devices (findable or not) has Remove, after a confirmation: it leaves the list and stops getting notifications; removing the device in use also ends its notifications in that browser. |
| DEC-64 | @AI answers everyday questions. Asked "what can I make for dinner with beef", @AI refused and pointed to the Album and Family database. Now @AI answers cooking, ideas, homework, how-to, simple maths and general questions straight away, in the language of the request; it says plainly that it cannot add, change or delete events or reminders (and where members can do it), and that it cannot see live information such as weather, prices or where people are. It names a part of the app only when asked how to do something in the app; a sentence steering to the Album or Family database is removed from an answer whose request is not about photos, logins, documents or the app. A 24-case @AI eval (tests/ai/reply.json, target 22) checks answers, language, calendar grounding, refusals and quoted-message injection. |
| DEC-65 | A new reminder never starts at night. The reminder form used to offer "an hour from now", so an AI card accepted after midnight saved a 3 AM reminder that would ring in the night. Now a new reminder (Add reminder, or an AI card without a time) starts at the next full hour when that is between 07:00 and 21:00; after midnight it is 9 AM that morning, late in the evening 9 AM the next morning, and a card for a later day is 9 AM that day. A time the card gives is kept. |
| DEC-66 | Sign-in messages and the CAPTCHA. A CAPTCHA token works once: the login form already asked for a new one after a failed try, but the demo buttons did not, so after one failed demo sign-in every later click was refused until the page was reloaded. Now a failed demo sign-in also gets a new check. Sign-in errors from Supabase Auth were shown in the server's raw words ("Invalid login credentials"); now a wrong password shows "Email address or password is incorrect.", an unconfirmed email "Confirm your email address first.", and a used or expired check "The security check ran out. Please try again when it has finished." Other sign-in errors keep the server's wording. |

## B. Product Scope

### B.1 Core Features

| ID | Feature | Summary |
| --- | --- | --- |
| F3 | Home: family chat | The home page: a group chat, messages that members can pin at the top, and the Reminders panel on the right |
| F4 | Reminders | Reminders for yourself or another member, including medication and errands such as Buy milk; tick-off; visibility and missed alerts; a Dashboard that shows upcoming events and reminders |
| F5 | Shared calendar | Events with participants, categories, repeats and reminders; month, week and agenda views; AI quick-add with a preview |
| F6 | AI assistant | Suggestion cards under chat messages that offer to add a calendar event or a reminder |
| F7 | Location sharing | Opt-in, time-limited sharing of last known location with chosen members |

### B.2 Supporting Features

| ID | Feature | Summary |
| --- | --- | --- |
| F1 | Accounts and authentication | Register with an email address, verify it, log in, reset password, delete account (phone number: v1, DEC-20) |
| F2 | Family and membership | Create a family with a name and avatar, invite by link or code, leave |
| F8 | Notifications | In-app notification centre and Web Push |
| F9 | Profile and settings | Profile page; settings for the family, notifications, AI suggestions, appearance and account |

### B.3 Optional and Future Features

Photos inside the chat (the shared album is in v0, DEC-21), an Instagram-style feed with posts, likes and comments, family check-in, emergency contacts, important documents, video, an AI family assistant beyond suggestions, a multilingual interface (English, Bahasa Malaysia, Chinese), multiple families per user, member removal, data export, native mobile apps.

### B.4 Exclusions

**Never planned, now or in the future**

- To-do lists, chores, projects and task assignment.
- An admin role.
- Medical advice, dosage recommendations, drug-interaction checks, and integration with healthcare systems or pharmacies.
- Hidden, compulsory or background location tracking, and location history.

**Excluded from v0 only**

- Private one-to-one chats, groups, voice or video calls, files and photos in the chat. (Voice messages, reactions and a shared album were added by DEC-21.)
- An Instagram-style post feed, and removal of one member by another.
- Financial management and payments.
- Editing a single occurrence of a repeating event or reminder (edits apply to future occurrences or the whole series).
- Native iOS and Android apps.

### B.5 MVP Definition and Cut Line

v0 is the MVP: features F1 to F9 as specified in section D, delivered as one GitHub repository with a live link where every function works, and verified against their acceptance criteria. This specification does not divide features into phases. v1, the real-life implementation, follows v0 (B.6).

Because the build time is one week, a **cut line** exists as a contingency, not as a phase. If time runs short, drop in this order: F7 location sharing, then the month and week calendar views (the agenda view stays), then pinned messages. Never cut F4 reminders or the Home chat, which are the main differentiators. If the AI service causes trouble, the plain event and reminder forms can ship without it.

**v0 deliverables**

- A public GitHub repository, with commits made between 1 and 7 December, containing the app, the database migrations, the Edge Functions, the tests and a README (what FamilyHub is, how to run it in 10 steps or fewer, the environment variables and the live link). The repository is public, so no secret key is committed: keys live in environment variables and `.env` is git-ignored from the first commit.
- A live link where every function in section D works in a normal browser. The frontend is hosted on GitHub Pages (free for a public repository) and the backend on Supabase, with a spending limit set for the AI service.
- Demo accounts: a ready-made demo family (for example Mum, Dad and a child) with a Demo login on the live link, so a reviewer can try several accounts without signing up or confirming an email. Sign-up by email or phone stays available for real use.
- A 2-minute demo video of the live link.
- One line on who the app is for, with proof that they used it (a screenshot, a quote or a photo).
- A short demo script.

**Submission.** The host expects four things by 8 December at 12:00 (assumed Malaysia time): a live link to the working product, the GitHub repository with commits made between 1 and 7 December, a 2-minute demo video, and one line on who the app is for with proof that they used it. Day 1 of the build plan (N.2) is 1 December and Day 7 is 7 December, so nothing is committed before 1 December and the first commit is made on Day 1.

### B.6 From v0 to v1 and Beyond

**v1 is the real-life implementation.** It takes v0 from a working project to something real families depend on. Its scope is not fixed yet and will be set from the real-family test of v0. Candidate scope:

- A rollout to real families beyond the test family, with a feedback channel.
- A final privacy notice and terms, a check of the AI provider's data terms, and data export and deletion on request.
- Production hosting: paid plans where the free tiers are not enough, a custom domain, backups with a tested restore, monitoring and alerts, and spending limits.
- Reminder reliability: more channels (for example WhatsApp) and installation guidance for phones.
- An accessibility audit with older users.

Enhancements after v0, in order of value:

| Order | Enhancement | Value |
| --- | --- | --- |
| 1 | Photo sharing: photos in the chat, then a shared cloud album | Memories in one private place |
| 2 | Multilingual interface | Access for Bahasa Malaysia and Chinese speakers |
| 3 | Member removal | Control over who belongs |
| 4 | Emergency contacts and important documents | Practical family information in one place |
| 5 | Instagram-style posts with likes and comments, family check-in | Richer family sharing |
| 6 | Multiple families per user, native apps | Wider reach |

## C. User Roles and Permissions

### C.1 Roles

| Role | Purpose | Can access | Can do | Restrictions | Interacts with others by |
| --- | --- | --- | --- | --- | --- |
| **Visitor** (no account) | Reach sign-up, login and invite preview | Public pages and the family name on an invite link | Register, log in, reset password | No family data | Opening an invite link |
| **Member** | Everyday participant; the only human role | Own profile; the chat; the calendar; own reminders and those shared with them; locations shared with them | Everything in C.2 | Cannot remove other members; sees another member's reminder or location only as C.3 and C.2 allow | Chatting, setting reminders for others, sharing location |
| **Scheduler** (system actor) | Runs reminders and clean-up | Only what its jobs need, using a service key that never reaches the browser | Create occurrences, send notifications, mark missed, delete expired location shares and old data | Not callable by users | Produces notifications for members |
| **AI service** (external) | Reads chat text and returns suggestions | Only the text sent to it for one check | Return a structured suggestion | Cannot read or change anything else; cannot create anything itself | Its suggestions appear as cards that members confirm |

A signed-in user who has not yet created or joined a family can only reach onboarding and settings.

### C.2 Permission Matrix

| Capability | Any member |
| --- | --- |
| View the chat, the calendar and the member list | Yes |
| Send chat messages; delete your own messages | Yes |
| Pin or unpin a message (up to 3 pinned) | Yes |
| Invite members; revoke an invite you created | Yes |
| Edit the family name and avatar | Yes |
| Leave the family | Yes |
| Remove another member | No |
| Create a reminder for yourself or for another member | Yes |
| See another member's reminder | Only if created by or for them, or set to Everyone (C.3) |
| Add an event | Yes |
| Edit or delete an event | Creator only |
| Use AI quick-add | Yes, 20 times per day |
| Accept or dismiss an AI suggestion | Yes; the first action wins |
| Switch AI suggestions off for the family | Yes; the chat tells everyone |
| Share your own location | Yes |
| View another member's location | Only if shared with them |
| Delete your own account | Yes; when the last member leaves, the family is deleted |

### C.3 Reminder Visibility Matrix

| Capability | Person it is for | Person who set it (if different) | Alert recipient | Other members: Only us | Other members: Everyone |
| --- | --- | --- | --- | --- | --- |
| See the reminder and its title | Yes | Yes | Yes | No | Yes |
| See status (Done, Skipped, Missed) | Yes | Yes | Yes | No | Yes |
| Receive the reminder notification | Yes | No | No | No | No |
| Receive the Missed alert | No | If chosen | Yes | No | Only if the alert goes to everyone |
| Mark Done or Skip | Yes | No | No | No | No |
| Edit or delete | Yes | Yes | No | No | No |
| Change Only us or Everyone | Yes | Yes, unless locked (C.4 rule 4) | No | No | No |

### C.4 Rules

1. There is no admin. No member has special rights over another.
2. When a member leaves, reminders set for them are deleted, reminders they set for others stay with the person they are for, their location share is deleted, and their chat messages remain attributed to Former member.
3. When the last member leaves, or deletes their account, the family and all its data are deleted after a warning.
4. If the person a reminder is for switches it to Only us, the person who set it cannot switch it back to Everyone.
5. The AI service and the Scheduler can only do what their rows in C.1 say. Neither can create a reminder or event on a member's behalf.

## D. Functional Requirements

Each feature follows the same structure: description, objective and outcome, users and dependencies, workflow, requirements (business rules and system behaviour), validation, errors and edge cases, and acceptance criteria. Errors are shown in plain language beside the field or in a banner (see F.5).

### D.1 Accounts and Authentication (FR-001 to FR-010)

**Description.** Accounts use an email address plus a password. This feature covers registration, verification (an email link), login, password reset, security settings and account deletion. A phone number is not collected in v0 (DEC-20).

**Objective and outcome.** Only verified people reach a family's private data. A verified email address is the recovery route; a phone number as a second route is a v1 feature.

**Users and dependencies.** Visitors (not signed in) see only the public pages. Members manage only their own account. Verification uses the email service.

**Workflow**

1. A visitor opens the app and chooses Sign up or Log in.
2. To sign up, the visitor enters a display name, an email address and a password, adds the registration code or an invite code, and ticks the privacy notice.
3. The system creates the account and sends a verification link by email.
4. The visitor opens the link and types the code on the Verify screen. Once both are confirmed, the visitor is signed in.
5. A returning member logs in with the same email address and the password.
6. A member who forgot the password enters the email address and receives a reset link.
7. From Settings, a member can change the password, change the email address, log out or delete the account.

**Requirements**

| ID | Requirement |
| --- | --- |
| FR-001 | Registration MUST collect a display name, an email address and a password, and MUST require the privacy-notice checkbox before the form can be submitted. In v0 it MUST also require a registration code set by the owner, or a valid family invite code, checked on the server before any email is sent. A phone number is not collected in v0 (DEC-20). |
| FR-002 | The system MUST create a profile linked to the account at sign-up, with time zone Asia/Kuala\_Lumpur and language en as defaults. |
| FR-003 | The system MUST send a verification link by email at sign-up and show the Verify screen. The email link expires after 24 hours. Resending is limited to once per 60 seconds per user and capped project-wide by the auth provider's rate limits, and a CAPTCHA MUST be passed at sign-up and login. (The SMS code is v1, DEC-20.) |
| FR-004 | A user who has not confirmed the email address MUST be blocked from creating or joining a family and shown a screen offering Resend and Use a different email address. |
| FR-005 | Login MUST accept an email address with the password, MUST be protected by a CAPTCHA and the auth provider's rate limits, and MUST show one generic error on failure. A per-account lockout (5 failures in 15 minutes) is deferred to v1 because the hosted auth provider does not offer it (DEC-19). |
| FR-006 | Login and sign-up messages MUST NOT reveal whether an email address is registered. |
| FR-007 | Password reset MUST send a one-time link by email, valid 1 hour. Using it MUST end all other sessions. |
| FR-008 | Changing the password MUST require the current password. Changing the email address MUST require re-verification before it takes effect. |
| FR-009 | Account deletion MUST require the password and a typed confirmation. It deletes the profile, location share, push subscriptions, notifications and reminders set for the member; chat messages stay attributed to Former member. If the member is the last in the family, the family and its data are deleted after an explicit warning (C.4). |
| FR-010 | After login the system MUST route: unverified to the verification screen; no family to onboarding; a pending invite code to the join screen; otherwise to Home. |

**v0 demo accounts.** In the v0 deployment the login screen also shows a Demo login. It lists the members of a ready-made demo family (for example Mum, Dad and a child) and signs in with one tap, so a reviewer can try several accounts without signing up or confirming an email. Demo accounts hold only fake data, are reset every night, and cannot change a password or email address or delete themselves. Demo login is switched off outside v0.

**Validation.** Display name: 2 to 50 characters. Email address: valid format, at most 254 characters, unique. Password: 8 to 72 characters with at least one letter and one number, and not the email address. The privacy-notice checkbox is required.

**Errors and edge cases**

- A verification link opened on a different device still verifies the account.
- An expired link or code shows Resend.
- An email that does not arrive can be resent after 60 seconds.
- Repeated wrong codes are slowed by the auth provider's rate limits; an expired code shows Resend.
- Signing up with an email address that is already registered shows the same generic message as a new sign-up.
- A network failure keeps the typed values and shows a retry message.

**Acceptance criteria**

- AC-1.1 A new user can register with an email address, confirm it and reach onboarding in under 2 minutes.
- AC-1.2 A wrong password shows one generic error, and login cannot be attempted without passing the CAPTCHA.
- AC-1.3 A reset link or code works once and then expires.
- AC-1.4 An unverified user cannot read or write family data.
- AC-1.5 Deleting an account removes the member's private data and leaves their chat messages attributed to Former member.

### D.2 Family and Membership (FR-011 to FR-019)

**Description.** Creating a family with a name and avatar, inviting people by link or code, joining, leaving, and editing the family name and avatar. There is no admin role.

**Objective and outcome.** A second member joins in under 3 minutes, and every member has the same say.

**Users and dependencies.** All members. Depends on D.1.

**Workflow**

1. A verified user without a family chooses Create a family or Join with a code.
2. Create: the user enters a family name and picks an avatar (a colour with initials, or an emoji). The system creates the family, adds the user as its first member and opens Home.
3. Any member opens Settings, then Family, then Invite, and creates an invite. The system shows a link and an 8-character code with Copy and Share buttons.
4. The invitee opens the link or enters the code, signs in if needed, sees the family name and avatar and who invited them, and taps Join.
5. The system adds the member, marks the invite used, and posts a system line in the chat: Mum joined the family.
6. Any member can later change the family name or avatar, or leave the family.

**Requirements**

| ID | Requirement |
| --- | --- |
| FR-011 | Creating a family MUST, in one transaction, create the family and add the creator as a member. |
| FR-012 | A family name MUST be 2 to 60 characters. The avatar MUST be one of 12 colours (shown with the family's initials) or an emoji. Any member MUST be able to change either, and each change MUST post a system line in the chat. |
| FR-013 | An invite MUST contain a random 8-character code (letters and digits without 0, O, 1, I, L), a 7-day expiry and a single-use limit. Any member MUST be able to create one. |
| FR-014 | A member MUST be able to list, copy and revoke the invites they created. A family MUST have at most 10 active invites. |
| FR-015 | Opening an invite link while logged out MUST route the visitor through sign-up or login and return them to the join confirmation with the code preserved. |
| FR-016 | Joining MUST fail with a specific message if the code is expired, revoked or used, if the user already belongs to a family, or if the family already has 20 members. |
| FR-017 | The member list MUST show avatar, display name and join date, and mark the current user as You. |
| FR-018 | A member MUST be able to leave after a confirmation that states the consequences in C.4 rule 2. No member can remove another in v0. |
| FR-019 | When the last member leaves, the system MUST warn that the family and all its data will be deleted, and on confirmation MUST delete everything. |

**Validation.** Family name: 2 to 60 characters, trimmed. Invite code: 8 characters, case-insensitive; more than 5 wrong attempts per hour per user are refused.

**Errors and edge cases**

- Invite forwarded to the wrong person: single use limits the exposure and its creator can revoke it.
- Two people use one code at the same moment: the first transaction wins and the second sees already used.
- A member added by mistake: they can only leave on their own.
- Two members rename the family at once: the last save wins and both changes appear as system lines.

**Acceptance criteria**

- AC-2.1 A member creates an invite, a second account joins through it, and both see each other in the member list within 3 minutes.
- AC-2.2 An expired, revoked or used code is rejected with a specific message.
- AC-2.3 A user already in a family cannot join another.
- AC-2.4 Any member can change the family name and avatar, and a system line appears in the chat.
- AC-2.5 When the last member leaves after the warning, no family data remains.

### D.3 Home: Family Chat and Pinned Messages (FR-020 to FR-033)

**Description.** The Home page is the family chat. A member sends text messages to the whole family and can pin a message so that it stays at the top. The Reminders panel sits on the right (on a phone, as a strip above the chat). The family avatar and name at the top left lead back to Home.

**Objective and outcome.** Everyday conversation and the things that must not be missed share one familiar place.

**Users and dependencies.** All members of the family. Depends on D.2. Any member can pin or unpin a message; only the author can delete one.

**Workflow**

1. After login a member lands on Home, which opens at the newest message.
2. The member types a message and sends it. It appears for everyone within 2 seconds.
3. To keep a message visible (a dinner time, a house rule), a member pins it. Pinned messages appear in a banner above the chat, and a system line says who pinned it.
4. When a pinned message is no longer needed, any member unpins it.
5. The Reminders panel shows the member's reminders; the member can tick one off without leaving the chat.

**Requirements**

| ID | Requirement |
| --- | --- |
| FR-020 | After login the system MUST open Home, showing the family avatar and name at the top left, the left sidebar, the chat in the centre and the Reminders panel on the right. Tapping the avatar and name MUST return to Home. |
| FR-021 | The chat MUST be one group chat per family, visible only to its members, with text, voice, photo and video messages (DEC-21, DEC-23, DEC-25). |
| FR-022 | A message MUST contain 1 to 1,000 characters after trimming and be shown with the sender's name, avatar colour and time. Line breaks MUST be kept and links MUST be shown as plain text. |
| FR-023 | Sending MUST work with the Enter key (Shift+Enter for a new line) or a Send button. A message that fails to send MUST stay in the box with a Retry option. |
| FR-024 | New messages MUST reach all connected members within 2 seconds without a page refresh. The chat MUST load 30 messages and load 30 more when the member scrolls to the top. |
| FR-025 | The chat MUST show an unread marker, and a count on the Home item of the sidebar, for messages received since the member last viewed the chat. |
| FR-026 | A member MUST be able to delete their own message. It disappears from their own chat and is replaced by 'Message deleted' for everyone else (DEC-24). |
| FR-027 | Any member MUST be able to pin a message from its menu and to unpin it again. At most 3 messages can be pinned; pinning a fourth MUST ask which pinned message to unpin first. |
| FR-028 | Pinned messages MUST appear in a banner above the chat showing the first line of each; tapping one MUST scroll to the message. Pinning and unpinning MUST add a system line naming the member. A pinned message that is deleted MUST leave the banner. |
| FR-029 | A new chat message MUST NOT send a push notification by default. A member can turn on chat notifications in Settings (D.8) or mute the chat. |
| FR-030 | The chat MUST show system lines for: a member joining or leaving, a change of family name or avatar, a message being pinned or unpinned, and the AI suggestions being switched on or off. |
| FR-031 | Chat messages MUST be kept for 12 months and then deleted automatically. |
| FR-032 | A member MUST NOT send more than 30 messages per minute. Beyond that the app refuses the message with a short notice. |
| FR-033 | The Reminders panel and suggestion cards MUST update live, with the same 2-second target as messages. |

**Validation.** Message body: 1 to 1,000 characters after trimming. Rate limit: 30 messages per minute per member. Pinned messages: at most 3. Messages from users who are not members are refused.

**Errors and edge cases**

- Offline: the app shows 'You are offline' and the unsent text stays in the box.
- A message is deleted while another member is pinning it: the action fails with 'This message was deleted'.
- Two members pin the same message at the same moment: it is pinned once.
- A fourth pin asks which of the three to unpin.
- A pinned message that reaches the 12-month limit is removed by the clean-up and leaves the banner.

**Acceptance criteria**

- AC-3.1 A message sent on one phone appears on another member's phone within 2 seconds.
- AC-3.2 A pinned message appears in the banner on every member's screen, and a fourth pin asks which to unpin.
- AC-3.3 A member can delete only their own message.
- AC-3.4 A user who is not in the family cannot read or send messages (security test).
- AC-3.5 Scrolling to the top loads 30 older messages.
- AC-3.6 A reminder ticked in the panel updates for the people who can see it within 2 seconds.

### D.4 Reminders (FR-034 to FR-052)

**Description.** Reminders for yourself or for another member: medication, appointments, errands such as Buy milk, or anything else. A reminder is ticked off when it is done. It can repeat, can be private or visible to the whole family, and can alert someone if it is missed. Each member's reminders also sit in the Reminders panel on Home.

**Objective and outcome.** Members remember what matters, a family member can help someone who forgets, and the family can see when something was done or missed.

**Users and dependencies.** Any member can create a reminder for themselves or another member. The person it is for ticks it off or skips it. Who else can see it depends on its visibility (C.3). Depends on D.2, D.3, D.5 and D.8, and on the Scheduler. The Dashboard also reads calendar events (D.5).

**Workflow**

1. A member taps Add reminder and enters what to remember (for example Buy milk or Morning medication), the date and time, the repeat, who it is for, who can see it and who is alerted if it is missed.
2. At the scheduled time the system creates an occurrence and notifies the person it is for.
3. The person taps Done (the tick) or Skip.
4. If nothing is tapped within 30 minutes, the occurrence becomes Missed and the chosen alert recipients are told.
5. A reminder set to Everyone appears in every member's panel under Family reminders, with its status.
6. A ticked reminder that does not repeat moves to the Done section of the Dashboard and is deleted after 30 days.

**Requirements**

| ID | Requirement |
| --- | --- |
| FR-034 | A reminder MUST have a title, a category (Medication, Appointment or Other), a date and a time. A note, a repeat rule and an end date are optional. A reminder such as Buy milk is an ordinary reminder with no special type. |
| FR-035 | For MUST be the member who creates it (the default) or another member of the family. |
| FR-036 | Visibility MUST be Only us (the default) or Everyone. Only us means the person it is for and the person who set it; Everyone means all members of the family. |
| FR-037 | Alert if missed MUST be Nobody, one chosen member, or Everyone. The default is Nobody when the reminder is for yourself and the person who set it when it is for another member; when Who can see it is set to Everyone, the default becomes Everyone. The member can change the default before saving. |
| FR-038 | Repeat MUST be one of: none, daily, weekly on chosen days, monthly, yearly, or every N days (2 to 30), with an optional end date. A monthly or yearly date that does not exist in a month (the 31st, 29 February) falls on the last day of that month. |
| FR-039 | The Scheduler MUST create each occurrence on time and MUST NOT create a duplicate if it runs twice. |
| FR-040 | The system MUST notify the person the reminder is for at the scheduled time, in the app (the notification centre, with a count on the bell) and by Web Push to every device that has push enabled (D.8). |
| FR-041 | The person it is for MUST be able to tick a reminder as Done (labelled Taken for Medication) or Skip it. The first action wins and later actions are ignored. |
| FR-042 | An occurrence not ticked or skipped within 30 minutes MUST become Missed. The alert recipients MUST be notified once, by an in-app notification and, where enabled, by Web Push. |
| FR-043 | A Missed occurrence MUST still be tickable as Done within 24 hours. It is then recorded as done late. |
| FR-044 | Each occurrence MUST keep a history (done, skipped, missed or done late, with time and member) for 12 months. Editing a reminder MUST affect future occurrences only. |
| FR-045 | Access MUST be enforced by the database: a member who is neither the person it is for, the person who set it, nor covered by Everyone MUST NOT be able to read the reminder or its history. |
| FR-046 | The person it is for, or the person who set it, can change visibility. If the person it is for sets Only us, the person who set it MUST NOT be able to set Everyone again. Choosing Everyone for a Medication reminder MUST first show a notice that the whole family will see its title and status. |
| FR-047 | The first time a member creates a Medication reminder, the app MUST show a notice that it is a reminder aid and that medical decisions belong with a healthcare professional. The system MUST NOT recommend dosages, suggest changes to a prescription or check interactions. |
| FR-048 | The Dashboard MUST keep ticked reminders that do not repeat in a collapsed Done section, deleted automatically after 30 days. Clear done MUST delete them at once after a confirmation. |
| FR-049 | The Reminders panel on Home MUST show Today and Family reminders as sticky notes (DEC-21, DEC-37), without an Add reminder button (reminders are added from the Dashboard, DEC-25); the Dashboard is reached from the sidebar. Overdue items MUST be labelled. Swiping a member's own due note away MUST record it as Done in one gesture (DEC-25). |
| FR-050 | The Dashboard (the first item in the left sidebar, replacing a separate Reminders page) MUST show upcoming events and reminders: a Today section and a Next 7 days section that list events and reminders together in time order, then the reminder tabs Mine, Set by me for others, Family and History. Reminders keep their Done, Skip and Add reminder actions and events open their details; the Dashboard stores no data of its own. |
| FR-051 | On a phone the Reminders panel MUST appear as a strip at the top of the chat, and the full list MUST be under the Dashboard tab. |
| FR-052 | A reminder suggested by the AI (D.6) MUST open the reminder form pre-filled. Nothing is saved until the member taps Save. |

**Validation.** Title: 1 to 120 characters. Note: up to 300 characters. Date and time: required, up to 2 years ahead; a time in the past asks the member to confirm. Repeat end date: after the start. At most 300 open reminders per family. The person it is for and any alert recipient must be members of the family.

**Errors and edge cases**

- The Scheduler runs late: the occurrence is still created and the notification shows the intended time.
- The person it is for leaves the family: their reminders are deleted; reminders they set for others stay.
- Push permission is denied: the in-app centre still works, and the app explains how to enable push.
- A reminder is stored with the time zone of the person it is for, and each member sees times in their own time zone.
- A tick made offline is sent when the device reconnects; the Missed timer uses the server time of the tick.
- Two members tick at the same moment: the first wins and the second sees the recorded result.
- Visibility is changed from Everyone to Only us while another member is viewing: the reminder disappears for them within 2 seconds.

**Acceptance criteria**

- AC-4.1 A reminder set for 2 minutes ahead produces one occurrence and one notification, not two.
- AC-4.2 Ticking Done on one device shows Done to everyone who can see the reminder within 2 seconds.
- AC-4.3 An unticked occurrence becomes Missed after 30 minutes and the alert recipient is notified once, by an in-app notification (and by Web Push where enabled).
- AC-4.4 A reminder set to Only us cannot be read by another member (security test); set to Everyone it appears for all within 2 seconds.
- AC-4.5 A reminder titled Buy milk, set for a member and visible to Everyone, shows in every member's panel; its tick shows who did it and when; Clear done removes ticked reminders.
- AC-4.6 When the person it is for sets Only us, the person who set it cannot set Everyone again.
- AC-4.7 The safety notice appears the first time a Medication reminder is created.

### D.5 Shared Calendar (FR-053 to FR-064)

**Description.** A family calendar with events, categories, participants, repeats and reminders, shown as month, week or agenda. A box at the top lets a member type a sentence that AI turns into an event (quick-add).

**Objective and outcome.** One schedule everyone can trust, filled in as easily as typing a sentence.

**Users and dependencies.** All members. Depends on D.2, D.8 and D.9. Quick-add uses the AI service.

**Workflow**

1. The member opens Calendar. The agenda view is the default on phones and the month view on desktop.
2. To add an event by form, they tap a day or Add event, fill in the fields and save.
3. To add an event by sentence, they type it in the box (for example, Mum says there is a dinner next Saturday) and press Enter.
4. For quick-add, a preview card first states what was understood in words (Dinner, Saturday 5 December, all day, everyone) with Add, Edit and Cancel. Once saved, the event appears for every member at once.
5. At the chosen offset before the start, each participant receives an Event reminder.

**Requirements**

| ID | Requirement |
| --- | --- |
| FR-053 | An event MUST have a title and a start. End or all-day, category (Medical, Family, Work or School, Birthday, Other), participants (default Everyone), repeat (none, weekly, monthly, yearly), reminder (none, 15 minutes, 1 hour, 1 day before), place and description are optional. |
| FR-054 | Month, week and agenda views MUST be available. The agenda lists the next 60 days grouped by day. |
| FR-055 | Timed events MUST be stored in UTC and shown in each viewer's time zone. All-day events MUST be stored as dates and shown on the same date to everyone. The end MUST be after the start. |
| FR-056 | Repeating events MUST be stored as a rule and expanded for the visible range. The Scheduler MUST evaluate the next occurrence of each repeating event for reminders. |
| FR-057 | Reminders MUST go to each participant at start minus the offset. Everyone means all members at the time of the reminder. An event created inside the offset window sends no reminder. |
| FR-058 | Only the creator MUST be able to edit or delete an event, and edits and deletes MUST apply to the whole series. Changing the start or the reminder MUST reset reminder delivery. |
| FR-059 | Birthdays and anniversaries MUST be created as all-day yearly events with category Birthday. |
| FR-060 | Categories MUST be shown with an icon and a text label, not only a colour. |
| FR-061 | The quick-add box MUST send the typed sentence, today's date, the member's time zone and the members' first names to the AI service, and MUST show the resulting event in a preview card that states it in words, with Add, Edit and Cancel. The event MUST be saved only when the member taps Add, and MUST be marked AI added. If the member has switched on Add AI events without asking (FR-102), the event MUST be saved at once and a notice MUST state what was added, with Undo, which deletes the event. |
| FR-062 | The AI MUST NOT invent details: with no time the event is all-day; participants are set only when members are named, otherwise Everyone. An ambiguous phrase such as next Saturday is resolved to one date, which is always shown in words. One sentence MAY create up to 3 events. |
| FR-063 | If the sentence has no clear date, nothing MUST be added and the app MUST ask for clarification (Which day? Try: Dinner next Saturday at 7 PM). If the AI service is unavailable, the event form MUST open with the sentence as the title. |
| FR-064 | Quick-add MUST be limited to 20 uses per member per day and 300 characters per sentence. The sentence is treated as data, the AI can only return events, and the server MUST validate every field (a valid date between yesterday and 2 years ahead, length limits, allowed categories) before saving. |

**Validation.** Title: 1 to 120 characters. Start and end: valid date-times (or dates for all-day), end after start. Place: 0 to 120 characters. Description: 0 to 1,000 characters. Participants: at least one, or Everyone. Quick-add sentence: 1 to 300 characters.

**Errors and edge cases**

- A yearly event on 29 February appears on 28 February in other years.
- Multi-day events appear on each day in month and week views.
- A participant leaves the family: they disappear from the participant list and the next reminder skips them.
- Overlapping events are both shown; nothing is blocked.
- A reminder time already in the past when saved is skipped silently and the form says Reminder not sent because the event is too soon.
- Two members quick-add the same dinner: the second preview warns Similar event already on the calendar, and the member can still tap Add or Cancel.

**Acceptance criteria**

- AC-5.1 An event created by one member appears in month, week and agenda views for another member within 2 seconds.
- AC-5.2 A reminder arrives within 60 seconds of the chosen offset.
- AC-5.3 A yearly birthday appears on the correct date in each year.
- AC-5.4 A member who did not create an event cannot edit or delete it, checked with a direct API call.
- AC-5.5 Typing dinner next Saturday at 7 PM shows a preview with the correct date and time within 5 seconds, and at least 18 of 20 test sentences give the correct date, time and title.
- AC-5.6 Cancel saves nothing; with Add AI events without asking on, the event is saved at once and Undo removes it; an unclear sentence adds nothing and asks for clarification.

### D.6 AI Assistant: Chat Suggestions (FR-065 to FR-077)

**Description.** The AI assistant reads the family chat and offers suggestion cards that turn plans and requests into calendar events or reminders. It only suggests; a member always taps. Calendar quick-add (D.5) uses the same service.

**Objective and outcome.** Plans said in passing are not lost, and nobody has to retype them.

**Users and dependencies.** All members and the AI service. Depends on D.3, D.4 and D.5.

**Workflow**

1. A member sends a message such as 'There will be a dinner this Sunday'.
2. The system waits about 5 seconds for follow-up messages, then checks the conversation with the AI service.
3. If something is worth saving, a suggestion card appears under the message.
4. A member taps a button on the card. A preview or form opens, and once the member saves it the card shows who acted.
5. Anyone can dismiss a card, which hides it for everyone.

**Requirements**

| ID | Requirement |
| --- | --- |
| FR-065 | The AI assistant MUST work on chat messages only, and only while the family setting is on (the default). |
| FR-066 | After a message is saved the system MUST wait about 5 seconds. Each new message restarts the wait, up to 20 seconds in total. It then MUST check the latest message together with up to 10 earlier ones. |
| FR-067 | The data sent MUST be limited to those messages, the senders' and members' first names, today's date and the time zone. Reminders, locations, notifications and any other data MUST NOT be sent. |
| FR-068 | The system MUST skip messages shorter than 4 characters, messages made only of emoji, deleted messages and system lines. |
| FR-069 | The AI MUST return zero to 2 suggestions per check, each with a kind (event or reminder), a title and, where present, a date, time and person. The server MUST validate the reply against a fixed schema and drop anything invalid. |
| FR-070 | A card MUST appear under the message it came from. Event cards offer Add to calendar and Dismiss. Reminder cards offer Add reminder and Dismiss. |
| FR-071 | Add to calendar MUST open the same preview as quick-add, with Add, Edit and Cancel (as FR-061); with Add AI events without asking switched on it saves at once and shows a notice with Undo. Add reminder MUST open the reminder form filled in, with For set to the member who tapped; the member chooses a time if the chat gave none, and nothing is saved until the member taps Save. |
| FR-072 | The first action on a card wins, and the card then reads, for example, Added to calendar by Mum. Dismiss MUST hide the card for everyone. Each member MUST be able to hide AI cards for themselves in Settings. |
| FR-073 | The AI MUST be cautious: it suggests only when the intent is clear, shows at most 5 cards per family per hour, never repeats a suggestion with the same kind, normalised title and date, and makes no suggestion for an event already on the calendar or an open reminder with the same title. |
| FR-074 | A notice MUST appear in the chat the first time it is opened, and in the privacy notice, saying that messages are sent to an AI service to find suggestions. |
| FR-075 | Any member MUST be able to switch AI suggestions off for the family in Settings. A system line MUST tell everyone. While off, no message is sent to the AI service. |
| FR-076 | Each family MUST be limited to 200 AI checks per day. If the cap is reached or the service is unavailable, the chat MUST work normally and no cards appear. |
| FR-077 | The system MUST store only the suggestion card (kind, title, date, status, who acted and the message it points to). Chat text MUST be treated as data, never as instructions, and the AI MUST be unable to create or change anything itself. |

**Examples**

| Chat message | Card |
| --- | --- |
| There will be a dinner this Sunday | Add to calendar: Dinner, Sunday 6 December, all day. Dismiss. |
| Help to buy milk later | Add reminder: Buy milk (time to choose). Dismiss. |
| Mum has a doctor's appointment on Friday at 3 | Add to calendar: Doctor's appointment, Friday 4 December, 3:00 PM. Dismiss. |
| haha ok | No card |
| On my way | No card |

**Validation.** Suggestion kind: event or reminder. Title: 1 to 120 characters. Date: a valid date between yesterday and 2 years ahead. Time: a valid time or none. Unknown fields are ignored.

**Errors and edge cases**

- A wrong date: it is shown in words on the card and can be edited before saving.
- The AI is slow or unavailable: no card appears and the chat is unaffected.
- Two members tap Add at the same moment: one item is created and the second sees the recorded result.
- The message is deleted before anyone acts: the card stays but shows Message deleted and its buttons are disabled.
- A message tries to instruct the AI (for example, ignore your rules): it is treated as text and can only produce a card.

**Acceptance criteria**

- AC-6.1 'There will be a dinner this Sunday' produces a calendar suggestion with the correct date within 10 seconds.
- AC-6.2 'Help to buy milk later' produces a reminder suggestion titled Buy milk with no time filled in.
- AC-6.3 At least 16 of 20 test chat snippets give the right suggestion, and at most 2 of 20 casual messages give a false one.
- AC-6.4 Nothing is created without a tap, and two members tapping Add at the same moment create one item.
- AC-6.5 Switching the family setting off stops all AI calls, checked in the function logs, and a system line appears in the chat.
- AC-6.6 At the daily cap, the chat still works and no card appears.

### D.7 Location Sharing (FR-078 to FR-088)

**Description.** Opt-in, time-limited sharing of the browser's last known position with chosen members. Viewers see a map pin and the time of the last update. This is not tracking: nothing is collected unless the member starts sharing, and the sharer always sees who can see them.

**Objective and outcome.** A parent can see that a child is on the way home when the child chooses to share, with full transparency and control.

**Users and dependencies.** Sharers and viewers. Depends on D.2, the browser geolocation feature and map tiles. It is reached from Location in the left sidebar.

**Workflow**

1. The member opens Location and taps Share my location.
2. An explanation screen states what is shared, with whom and for how long. The member picks viewers and a duration (1 hour, 4 hours, until midnight, until I stop) and taps Start sharing.
3. The browser asks for permission. If granted, the app sends the position about once a minute while it is open.
4. A banner on every screen says Sharing your location with N people, with a Stop button.
5. Viewers open Location and see a pin per sharer with name and Updated N minutes ago.
6. Sharing ends when the member taps Stop, the duration expires or the member logs out. The stored position is deleted.

**Requirements**

| ID | Requirement |
| --- | --- |
| FR-078 | Location sharing MUST be off by default and MUST NOT request browser permission until the member taps Start sharing on the explanation screen. |
| FR-079 | The member MUST choose at least one viewer and a duration before sharing starts. The viewer list and expiry MUST stay visible and editable while sharing. |
| FR-080 | While sharing and while the app is open, the app MUST send the position at most once every 60 seconds. |
| FR-081 | The system MUST store only the latest position (latitude, longitude, accuracy, time) per sharer and MUST NOT keep history. |
| FR-082 | While sharing is on, the sharer MUST see that on every screen: a red "Sharing" tag on the Location item of the navigation (DEC-44). Who can see them and Stop sharing are on the Location page. |
| FR-083 | Stop, expiry or logout MUST delete the stored position within 60 seconds. The Scheduler MUST remove expired shares every minute. |
| FR-084 | Only the listed viewers MUST be able to read a position. The database MUST enforce this. |
| FR-085 | The map MUST show a pin per sharer with name and Updated N minutes ago. A position older than 15 minutes MUST be shown grey with Last seen N minutes ago. An accuracy worse than 100 metres MUST show a circle. |
| FR-086 | The map MUST display OpenStreetMap attribution. |
| FR-087 | If permission is denied or location is unavailable, the app MUST explain why sharing cannot start and how to change the browser setting. |
| FR-088 | The app MUST NOT track in the background. When the app is closed or the phone is locked, updates pause and viewers see the age of the last position. |

**Validation.** Viewers: at least 1, all in the same family. Duration: 1 hour, 4 hours, until midnight (profile time zone) or until stopped. Position: latitude -90 to 90, longitude -180 to 180, accuracy 0 or more metres.

**Errors and edge cases**

- Indoors or no signal: viewers see the last known position and its age.
- Permission withdrawn in the browser while sharing: sharing stops, the banner disappears and the member is told why.
- A viewer leaves the family: their access ends immediately.
- On a desktop computer the position may be approximate: the large accuracy circle makes this visible.
- The member closes the app without stopping: the share continues until expiry but the position ages and turns grey.

**Acceptance criteria**

- AC-7.1 Nothing is requested from the browser and nothing is stored before the member taps Start sharing.
- AC-7.2 Stop deletes the stored position within 60 seconds, checked in the database.
- AC-7.3 A member who is not a listed viewer receives no rows from a direct API read.
- AC-7.4 A position older than 15 minutes appears grey with its age.
- AC-7.5 The sharing banner is visible on every screen while sharing is on.

### D.8 Notifications (FR-089 to FR-097)

**Description.** An in-app notification centre, Web Push to installed devices, with per-type preferences. Triggers and recipients are listed in section L.

**Objective and outcome.** The right person sees the right thing at the right time without being flooded.

**Users and dependencies.** All members and the Scheduler. Depends on D.1 and the push service.

**Workflow**

1. An event in the system (a reminder due or missed) creates a notification record for each recipient.
2. The member sees the bell count change live and, if push is enabled and the app is closed, receives a push message.
3. Tapping the bell opens the centre; tapping an item marks it read and opens its target.
4. In Settings the member enables push for this device and sets which types may push.

**Requirements**

| ID | Requirement |
| --- | --- |
| FR-089 | Every notification MUST be stored with type, recipient, target link, creation time and read time, and appear in the notification centre newest first. The types are reminder\_due, reminder\_missed, chat\_message and event\_reminder. |
| FR-090 | The bell MUST show the unread count (99+ cap) and update live. Tapping an item MUST mark it read and open its target. Mark all as read MUST be available. |
| FR-091 | Web Push MUST be opt-in per device. The app explains the benefit first and requests browser permission only after the member's first meaningful action, not on first load. Subscriptions can be removed in Settings. |
| FR-092 | Push text MUST be short and MUST NOT include notes. The push for a Medication reminder says Time for your reminder (8:00 AM) unless the member turns on Show reminder titles for Medication in notifications. |
| FR-093 | Preference toggles (Missed reminder alerts, Event reminders, Chat messages) MUST control push delivery. Chat messages are off by default. The in-app centre always records every notification. |
| FR-094 | A Reminder due notification MUST NOT be suppressible by the toggles or quiet hours. It stops only when the reminder is deleted or ended. |
| FR-095 | Optional quiet hours (default off) MUST suppress push, not in-app records, for every type except reminder\_due and reminder\_missed. |
| FR-096 | On iOS the app MUST explain that push needs the app added to the Home Screen and show how. When push cannot be delivered, the in-app notification MUST still be shown, and Settings MUST tell the member that reminders can arrive late if the app is not opened. Delivery failures MUST be handled as specified in section L. |
| FR-097 | Notifications older than 30 days MUST be deleted nightly. |

**Validation.** Quiet hours: two times in HH:MM, not equal. Preference toggle: one per type. Push subscription: endpoint and keys issued by the browser; at most 5 devices per member.

**Errors and edge cases**

- Permission denied in the browser: Settings explains how to re-enable it and the in-app centre keeps working.
- App open in the foreground: the member sees an in-app toast instead of an operating-system push, so nothing is shown twice.
- Two devices enabled: each device receives the push.
- A subscription has expired: the system removes it when the push service reports it gone.
- The target of a notification was deleted: the target page explains that the item no longer exists.

**Acceptance criteria**

- AC-8.1 The unread count updates live and drops when an item is opened.
- AC-8.2 Tapping a notification opens its target and marks it read.
- AC-8.3 A Medication reminder push contains no title unless the member enabled it.
- AC-8.4 With push unavailable, a Missed alert still appears in the in-app notification centre as soon as the app is open.

### D.9 Profile and Settings (FR-098 to FR-105)

**Description.** A Profile page for the member's own details, and a Settings page for the family, notifications, AI suggestions, appearance and account. Both are reached from the bottom of the left sidebar (More on phones).

**Objective and outcome.** Each member controls how the app looks, how it contacts them and what is shared about them.

**Users and dependencies.** All members. Draws on D.1, D.2, D.4, D.6, D.7 and D.8.

**Workflow**

1. The member opens Profile to change their name, avatar colour or time zone.
2. They open Settings and choose a section: Family, Notifications, AI suggestions, Appearance, Language, Account, Privacy and about.
3. Changes save as soon as they are made and a confirmation toast appears.

**Requirements**

| ID | Requirement |
| --- | --- |
| FR-098 | Profile MUST let the member edit display name, avatar colour (8 options) and time zone (default Asia/Kuala\_Lumpur). |
| FR-099 | Settings MUST contain these sections: Family (name, avatar, members, invites), Notifications, AI suggestions, Appearance (large text mode), Language (English only in v0), Account (password, email address, log out, delete; a phone number is v1, DEC-20) and Privacy and about. |
| FR-100 | Large text mode MUST offer Normal, Large (125%) and Extra large (150%), apply immediately and persist per account. |
| FR-101 | A Who can see my data screen MUST list the reminders about the member that are set to Everyone, every alert recipient, and every location viewer with its expiry, each with a Revoke or Switch to Only us button that takes effect within 5 seconds. |
| FR-102 | The AI suggestions section MUST show the family setting (FR-075) a personal switch to hide AI cards, and a switch Add AI events without asking (off by default), which saves AI-created events at once and notifies the member of each. |
| FR-103 | Notification settings MUST provide the toggles, quiet hours and per-device push list defined in D.8. |
| FR-104 | Privacy and about MUST show the privacy notice, the medication safety notice, the AI notice, the app version and a feedback link. |
| FR-105 | Settings changes MUST reach the member's other signed-in devices within 5 seconds. |

**Validation.** Display name: 2 to 50 characters. Avatar colour: one of 8 predefined colours. Time zone: a valid IANA name. Text size: normal, large or extra large. Language: en in v0.

**Errors and edge cases**

- Changing the time zone while reminders exist: a notice explains that only future occurrences move.
- Two devices change settings at once: the last write wins.
- Extra large text: every screen MUST remain usable at 200% browser zoom without horizontal scrolling.

**Acceptance criteria**

- AC-9.1 Large text applies immediately and survives logout and login.
- AC-9.2 Who can see my data lists every Everyone reminder about the member and every location viewer, and the buttons take effect within 5 seconds.
- AC-9.3 A time zone change affects only occurrences that have not yet been created.

## E. User Journeys and System Workflows

This section shows the main journeys end to end, including failure paths. Feature-level workflows are in section D.

### E.1 Registration and Onboarding

```mermaid
flowchart TD
  A[Visitor opens the app] --> B{Has an invite link}
  B -->|Yes| C[Sign up or log in with code kept]
  B -->|No| D[Sign up or log in]
  C --> E{Email and phone verified}
  D --> E
  E -->|No| F[Verification screen]
  F --> E
  E -->|Yes| G{Already in a family}
  G -->|Yes| H[Home chat]
  G -->|No and has code| I[Join confirmation]
  G -->|No| J[Create or join a family]
  I -->|Valid code| H
  I -->|Invalid or expired| K[Error message and enter another code]
  K --> J
  J --> H
```

1. A visitor signs up with a display name, an email address and a password, and accepts the privacy notice.
2. The system sends a verification link by email and shows the Verify screen.
3. The visitor opens the link and types the code, is signed in and reaches onboarding.
4. They choose Create a family (name and avatar) or Join with a code.
5. They land on Home, the family chat, which invites them to say hello and add a first reminder.

### E.2 Authentication and Account Management

1. Returning users log in with their email address and password and land on Home.
2. A forgotten password is reset by a link or a code; other sessions end.
3. Sessions refresh silently until the member logs out (an inactivity timeout is deferred to v1, A-16).
4. Profile and Settings let the member change name, password and email address, review what is shared, and delete the account.
5. Deleting an account asks for the password, then a typed confirmation, then removes private data as in FR-009.

### E.3 Chat and Pinned Messages

1. A member opens Home and types a message. It appears for everyone at once.
2. Others reply in the same chat. An unread badge shows on the Home tab for members who are elsewhere.
3. To keep something visible, such as a dinner time or a house rule, a member pins the message from its menu. It appears in the banner above the chat for everyone.
4. Pinned messages stay in the banner until someone unpins them; a fourth pin asks which to unpin.

### E.4 Reminder Workflow

```mermaid
flowchart TD
  A[Scheduler runs every minute] --> B{Reminder time matches}
  B -->|No| A
  B -->|Yes| C[Create pending occurrence once]
  C --> D[Notify the person it is for]
  D --> E{Action within 30 minutes}
  E -->|Done| F[Record done and update viewers]
  E -->|Skip| G[Record skipped and update viewers]
  E -->|No action| H[Record missed]
  H --> I[Notify the alert recipients]
  I --> J{Push available}
  J -->|No| K[In-app notification only]
  J -->|Yes| L[Finished]
  H --> M[Person can mark Done within 24 hours]
```

1. A member adds a reminder: who it is for, title, time, repeat, who can see it and who is alerted if it is missed.
2. At the scheduled time the person it is for is notified and sees it in the sidebar.
3. They tap Done or Skip. The creator, and every member if it is set to Everyone, sees the status.
4. With no action after 30 minutes the occurrence is Missed and the alert recipients are notified.
5. A reminder such as Buy milk works the same way: the person it is for ticks it Done, and everyone who can see it sees the tick.

### E.5 From Chat Message to Plan

```mermaid
flowchart TD
  A[Member sends a chat message] --> B[Wait about 5 seconds for more messages]
  B --> C{AI suggestions on and cap not reached}
  C -->|No| Z[Chat works as normal]
  C -->|Yes| D[Send latest messages to the AI service]
  D --> E{Something worth saving}
  E -->|No| Z
  E -->|Yes| F[Validate and show a suggestion card]
  F --> G{A member taps}
  G -->|Add| H[Open the preview or reminder form and save]
  G -->|Dismiss| I[Hide the card for everyone]
  H --> J[Card shows who added it]
```

1. Dad writes in the chat: 'There will be a dinner this Sunday'.
2. About 5 seconds later a card appears under his message: 'Add to calendar: Dinner, Sunday 6 December, all day'.
3. Mum taps Add to calendar and then Add on the preview. The event appears on the calendar for everyone and the card reads 'Added to calendar by Mum'.
4. Mum writes 'Help to buy milk later'. A card offers Add reminder, and she taps it. The reminder form opens with the title Buy milk; she picks a time, sets it to Everyone and saves, and it stays in everyone's Reminders panel until it is ticked off.

### E.6 Location Sharing Workflow

1. The member opens Location and taps Share my location.
2. They read the explanation, choose viewers and a duration, and tap Start sharing.
3. The browser asks for permission. If refused, the app explains how to change it and nothing starts.
4. While sharing, the banner is visible on every screen and the position updates about once a minute while the app is open.
5. Viewers see a pin with its age. After 15 minutes without an update the pin turns grey.
6. Sharing ends at Stop, at expiry or at logout, and the stored position is deleted.

### E.7 Success and Failure Scenarios

| Scenario | System behaviour | What the user sees |
| --- | --- | --- |
| Invite code expired | Join is rejected | This invite has expired. Ask a family member for a new one. |
| Wrong password | Login is rejected | Email address or password is incorrect. |
| Too many login attempts | The auth provider's rate limit refuses further attempts for a while | Too many attempts. Try again in a few minutes or reset your password. |
| Message sent while offline | The send fails and the text is kept | You are offline. Your message was not sent. Retry when you are connected. |
| Browser notifications blocked | Push stays off; in-app notifications continue | Notifications are blocked in your browser. Turn them on in browser settings to get reminders. |
| Reminder not acknowledged | The occurrence becomes Missed and the alert recipients are notified | Missed: Morning medication at 8:00 AM. You can still mark it as done. |
| Location permission denied | Sharing does not start | We could not get your location. Check your browser settings. |
| Quick-add sentence without a date | Nothing is added | Which day? Try: Dinner next Saturday at 7 PM. |
| AI service unavailable | No card or event is created; the form opens for quick-add | The assistant is not available right now. |
| Rate limit exceeded | The request is refused | You are doing that too quickly. Try again in a few minutes. |
| Server error | The request fails and a retry is offered | Something went wrong on our side. Please try again. |
| Successful save | Data is stored and shown | Saved. |

### E.8 Feedback Conventions

| Feedback type | When used | Behaviour |
| --- | --- | --- |
| Success toast | After a save, tick or send | Disappears after 4 seconds and is announced to screen readers |
| Inline field error | Validation failure | Shown under the field with an icon and text; focus moves to the first error |
| Banner | Offline, reconnecting, notifications off, location sharing active | Stays until the condition ends |
| Confirmation dialog | Delete, leave, revoke, clear done | Names the item and the consequence; focus starts on Cancel |
| Empty state | A list has no items | Explains what belongs there and offers the primary action |
| Undo toast | After an AI-added event saved without asking, or after deleting a reminder | Offers Undo for 5 seconds |

## F. UI/UX Design Specifications

### F.1 Overall Design Direction

Calm, warm and uncluttered. The interface uses large type, generous spacing, rounded cards, clear icons that always carry a text label, and one primary action per screen. The home page is a chat, so the look is familiar from messaging apps. Nothing is communicated by colour alone. A light theme is the default; a dark theme that follows the device setting SHOULD be provided.

| Token | Value | Use |
| --- | --- | --- |
| Background | #FAFAF7 | Page background |
| Surface | #FFFFFF | Cards, chat area and sheets |
| Text | #1F2933 | Body text |
| Muted text | #52606D | Secondary text |
| Primary | #5BB8F5 (light blue); text and icons placed on it use #1F2933, not white | Buttons, links, active navigation, own message bubbles |
| Accent | #E07A2F | Badges and highlights such as the pinned banner; never used for text |
| Danger | #B42318 | Destructive actions and errors |
| Success | #2F7D4F | Confirmations |
| Focus ring | #2563EB, 3 px | Keyboard focus on every interactive element |

Text colours are chosen to meet 4.5:1 contrast on their backgrounds; confirm each pair with a contrast checker during the build.

- **Typography:** system UI font stack (no web fonts, for speed); 16 px base with 1.5 line height; headings 24, 20 and 18 px. Large text mode scales the root size to 125% or 150%.
- **Shape and spacing:** 12 px corner radius; spacing steps of 4, 8, 12, 16, 24 and 32 px.
- **Touch targets:** at least 44 by 44 px.
- **Icons:** one icon set, always paired with a text label in navigation and buttons.

### F.2 Navigation Structure

Every screen has a top bar. At the top left is the family avatar with the family name; tapping it returns to Home. At the right are the notification bell with its unread count and the member's own avatar, which opens a menu with Profile, Settings and Log out. Primary navigation depends on screen size.

| Destination | Desktop and tablet (left sidebar) | Phone (bottom bar) |
| --- | --- | --- |
| Home (family chat) | The family avatar and name at the top left | Tab |
| Dashboard | Sidebar item | Tab |
| Calendar | Sidebar item | Tab |
| Location | Sidebar item | Tab |
| Settings | Bottom of the sidebar | Inside More |
| Profile | Bottom of the sidebar and the avatar menu | Inside More and the avatar menu |

On desktop, Home also shows the Reminders panel as a right sidebar. On phones the panel is a strip at the top of the chat. The active destination is shown with an icon, a text label and a highlight.

### F.3 Main Pages and Screens

For each page: what the user sees, what they can do, and how the interface responds.

**Public and onboarding pages**

| Page and route | What users see | What they can do | How the interface responds |
| --- | --- | --- | --- |
| Log in (/login) | An email field, a password field, a Show password toggle, links to Forgot password and Sign up, and in v0 a Demo login listing the demo members | Log in | The button shows a spinner; errors appear under the fields and focus moves to the first one; success routes by FR-010 |
| Sign up (/signup) | Display name, email address, password with a live rule checklist, a registration code field, a privacy checkbox with link | Register | The button stays disabled until the form is valid; success shows the Verify screen |
| Verify (/verify) | The email address and whether it is confirmed, Resend (after a CAPTCHA), and Use a different email address | Resend, change the address | Resend is disabled with a 60-second countdown; the page routes on automatically once verified |
| Reset password (/reset) | An email field, then a new-password form from the emailed link | Request a link, set a password | The same confirmation is always shown; success links to Log in |
| Welcome (/welcome) | Two large buttons: Create a family and Join with a code | Create or join | Create opens a name field and an avatar picker; Join opens an 8-character code entry that capitalises as you type |
| Join (/join/:code) | Family name and avatar, who invited you, Join and Cancel | Confirm | A spinner, then Home with a welcome toast; an invalid code explains why and offers another entry |

**Main application pages**

| Page and route | What users see | What they can do | How the interface responds |
| --- | --- | --- | --- |
| Home (/) | The pinned banner, the chat with suggestion cards under messages, the composer, and the Reminders panel (right sidebar, or a strip on phones) | Chat, pin messages, tap cards, tick Done in the panel, add reminders | New messages appear live; sending shows a Sending state; a New messages divider marks unread; cards update to show who acted; the panel updates live |
| Dashboard (/dashboard) | Today and Next 7 days lists with events and reminders together in time order; tabs Mine, Set by me for others, Family and History; Add reminder and Add event buttons | Add and edit reminders, tick Done, Skip, change visibility, Clear done, open an event | Status chips show icon and word; a Missed item offers Mark done; every reminder shows Visible to: Only us or Everyone |
| Calendar (/calendar) | A box Tell the calendar what is happening; a Month, Week and Agenda switch; Today; category filter; Add event | Type a sentence and press Enter, move through dates, open and create events | A preview card says what was understood, with Add, Edit and Cancel; the chosen view is remembered |
| Location (/location) | A map with pins, a list of people sharing, a Share my location button | Start or stop sharing, view pins | A persistent banner shows while sharing; an explanation appears before the browser prompt; stale pins turn grey |
| Notifications (/notifications) | Newest first, unread marked, Mark all as read | Open an item, mark read | The unread count updates live; a deleted target shows an explanation |
| Profile (/profile) | Display name, avatar colour, time zone | Edit | Saves at once with a toast |
| Settings (/settings) | Sections for Family, Notifications, AI suggestions, Appearance, Language, Account, Privacy and about | Change family name and avatar, invite, leave, switch AI suggestions, set large text | Changes save at once; switching AI suggestions posts a line in the chat; leaving asks for confirmation |

### F.4 Components, Forms, Buttons and Menus

| Component | Purpose | Behaviour |
| --- | --- | --- |
| Family header | Family avatar and name at the top left | Tapping returns to Home |
| Message bubble | One chat message | Own messages on the right in the primary colour, others on the left; avatar, name and time on every message; a long press or menu offers Delete (own) and Pin |
| Pinned banner | Up to 3 pinned messages above the chat | One line each; tapping jumps to the message |
| Suggestion card | An AI offer under a message | Shows the interpreted item in words, with its buttons; after an action it reads Added to calendar by Mum |
| Composer | Message entry | Multi-line field and Send button; disabled offline |
| Reminders panel | Today, Upcoming, Family reminders | Live; each item has a status chip and a quick Done button |
| Sheet or side panel | Reminder and event forms | Full-height sheet on phones, side panel on desktop; Esc or Back closes; an unsaved-changes prompt protects entries |
| Confirmation dialog | Destructive actions | Names the item and the consequence; focus starts on Cancel |
| Toast and banner | Feedback | As described in E.8 |
| Status chip | Done, Skipped, Missed, Overdue, Pinned, AI added | Always an icon, a word and a colour |
| Calendar | Month, week and agenda views | Keyboard navigable; events show a category icon |
| Map | Location pins | OpenStreetMap tiles with attribution; each pin has a matching text row |
| Avatar | Member identity | Coloured circle with initials; the name is always shown beside it |

**Forms**

- Labels sit above fields and are never replaced by placeholders; required fields say required in words.
- Validation runs on blur and on submit; errors are in plain language beside the field.
- Input types match the data (email, date, time) so phones show the right keyboard; autocomplete attributes are set.
- The Save button is disabled only while submitting; Cancel is always available.
- Times display in the device's 12 or 24-hour style and are stored in 24-hour form.
- Destructive buttons use the Danger colour and always ask for confirmation.

**Buttons and menus**

- Variants: primary (filled), secondary (outlined), text and destructive; one primary button per screen.
- Icon-only buttons have an accessible name and a tooltip.
- Menus open on tap or Enter, close on Esc or an outside tap, and return focus to the trigger.

### F.5 Loading, Empty, Success and Error States

| State | Pattern | Example text |
| --- | --- | --- |
| Loading | Skeleton rows after 300 ms; a spinner inside buttons | None; the layout holds its shape |
| Empty chat | A sentence and the composer | Say hello to your family. |
| Empty reminders | A sentence and the primary action | No reminders yet. Add the first one. |
| Success | A toast | Saved. |
| Error | Inline message or a banner with Retry | We could not load the chat. Try again. |
| Offline | A banner and read-only data | You are offline. Showing the last loaded data. |

### F.6 Responsive Behaviour

| Aspect | Phone (under 640 px) | Tablet (640 to 1023 px) | Desktop (1024 px and wider) |
| --- | --- | --- | --- |
| Navigation | Bottom tab bar | Left sidebar collapsed to icons with labels on hover and focus | Full left sidebar |
| Home | Single column; Reminders strip above the chat | Chat with the Reminders panel below the pinned banner | Three columns: sidebar, chat (about 600 px wide), Reminders panel |
| Calendar default view | Agenda | Week | Month |
| Forms | Full-height bottom sheet | Centred modal | Side panel |
| Location | Map above the list | Map beside the list | Map beside the list |

### F.7 Accessibility Considerations

1. Target WCAG 2.1 level AA.
2. Use semantic landmarks (header, nav, main), ordered headings and one main heading per page. The chat is a log region with a polite live announcement for new messages.
3. Every interactive element works by keyboard with a visible 3 px focus ring. Modals trap focus and return it on close.
4. Every field has a programmatic label. Errors are linked to their fields and announced.
5. Text contrast is at least 4.5:1 (3:1 for large text and component borders). Information is never carried by colour alone.
6. Content stays usable at 200% zoom and in Extra large text mode without horizontal scrolling. Reduced-motion settings are honoured.
7. Toasts use polite live regions; urgent banners use the alert role.
8. Touch targets are at least 44 by 44 px, and every gesture has a button alternative.
9. The map has a text list of the same information; the calendar has an agenda view.
10. Automated checks (axe) run in the test suite, plus a manual screen reader pass (VoiceOver or TalkBack) on Home, the reminder form and a medication reminder.
