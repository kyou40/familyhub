# FamilyHub: Product Requirements Document

**Project:** ILMUcode: Jom Bina

**Product:** FamilyHub

**Type:** Private family social and coordination web app, installable as a PWA

**Document version:** 1.5, draft for build (consistency fixes of 1 December are listed in the review table at the end of Spec Part 2)

**Release:** v0 is this build: a public GitHub repository with commits made between 1 and 7 December, a live link where every function works, and demo accounts so a reviewer can try several members without signing up. v1 is the real-life implementation that follows.

**Tagline:** One Family. One Place. Everything Organised.

## 1. Overview

FamilyHub is a private web app for one family. It brings together a family chat as the home page (with pinned messages), reminders, a shared calendar and opt-in location sharing, with an AI assistant that turns everyday conversation into reminders and events, so the news, plans and reminders that families normally spread across chat threads and paper notes live in one place.

Its core functions in v0 are:

- **Home:** the family chat is the home page. Members talk, pin important messages and see their reminders in the right sidebar.
- **Reminders:** reminders for yourself or for another family member, including medication, with clear Done and Missed tracking. A reminder can be private or visible to everyone, and an errand such as Buy milk is simply a reminder that is ticked off when done.
- **Shared calendar:** events, birthdays and appointments for the whole family, with AI quick-add: type a sentence and confirm the event.
- **Location share:** opt-in, time-limited sharing of where you are.

**AI assistant:** it works across the app. It reads the family chat and offers to turn what people say ('dinner this Sunday', 'help to buy milk later') into a calendar event or a reminder (such as Buy milk). It only suggests; a member always taps to confirm.

FamilyHub is private to the family. It is not a public social network and its chat is one group chat for the whole family. It keeps the things worth keeping (news, plans and reminders) in one familiar place. Photo sharing, including a cloud album, is planned for after v0.

**Vision:** Make everyday family life more connected, organised and manageable through a simple and accessible digital platform.

## 2. Problem Statement

Families stay in touch through group chats, phone galleries, paper notes and separate apps, and each tool handles only part of family life. Typical failures:

- Important messages get buried in chat history.
- Plans and requests made in casual conversation ('dinner this Sunday', 'help to buy milk later') are never turned into a calendar entry or a reminder, so they get forgotten.
- Nobody is sure what needs buying or whether it has been bought.
- A parent forgets an appointment or a medication, and relatives only find out later.
- A student living away from home has no easy, respectful way to follow family life.
- Existing apps each solve one slice (chat, calendar, location, reminders), so families juggle several and not everyone adopts all of them.

**Core problem:** there is no single, easy-to-use private place where a family can share news, plan the week and remember what matters.

## 3. Goals, Non-Goals and Success Criteria

### 3.1 Goals

1. Let a family set up a private shared space in under three minutes.
2. Give the family one familiar chat as the home page, where everyday talk, pinned messages and plans meet.
3. Help family members remember appointments and medication reliably, including reminders set by someone who cares for them.
4. Keep everyday planning (reminders and the calendar) in sync between members, and let an AI assistant turn everyday conversation into reminders and events, with members always confirming.
5. Keep everything private to the family, with location and reminders visible only to the people the owner chooses.

### 3.2 Non-goals for v0

- Replacing WhatsApp. The family chat is one group chat for the whole family, with no private one-to-one chats, voice, video calls, photos, files or reactions in v0.
- To-do lists, chores, projects and task assignment, and an admin role: not planned, now or in the future.
- Public profiles, following, or sharing outside the family.
- Medical advice, dosage recommendations, drug-interaction checks, and integration with healthcare systems or pharmacies: not planned, now or in the future.
- Hidden, compulsory or background location tracking, and location history: not planned, now or in the future.
- Photos and video (photo sharing and a shared album are planned for after v0), Instagram-style posts, likes and comments, and family financial management or payments.
- Native iOS and Android apps (the web app is installable as a PWA instead) and AI features beyond the calendar quick-add and the chat suggestions.

### 3.3 Success criteria for v0

| # | Criterion | Target |
| --- | --- | --- |
| 1 | A family can register, create a space and invite a second member | Completed in under 3 minutes without help |
| 2 | Chat and pinned messages work | A chat message appears for other members within 2 seconds; a pinned message stays at the top of the chat |
| 3 | Reminders can be set and acknowledged | Reminder arrives within 1 minute of the scheduled time in testing; Done or Missed is visible to the person who set it, and to the whole family when the reminder is set to Everyone |
| 4 | Family events can be created and viewed | Month, week and agenda views available |
| 5 | Reminders can be shared and ticked off | A reminder set to Everyone on one phone appears on another within 2 seconds, and its tick shows who did it |
| 6 | Events can be added by typing a sentence | A sentence such as 'dinner next Saturday at 7 PM' shows the right preview within 5 seconds; at least 18 of 20 test sentences give the right date and time |
| 7 | Real-world use | At least one family member other than the developer uses the deployed app on their own device on 5 or more separate days |
| 8 | AI suggests plans from conversation | A chat message such as 'there will be a dinner this Sunday' produces a calendar suggestion within 10 seconds; at least 16 of 20 test chat snippets give the right suggestion and at most 2 of 20 casual messages give a false one |

## 4. Target Users

| Persona | Situation | Needs | Design implication |
| --- | --- | --- | --- |
| **The Organiser** (parent, 40 to 55) | Works full time, runs the household, often the one coordinating everyone | Pin important messages, keep the calendar and reminders in sync, remember appointments | Fast messaging, clear reminders, few taps |
| **The Student Away from Home** (18 to 25) | Studies in another city and wants to stay close without nagging | Follow family news in the chat, set a reminder for a parent, share location when travelling home | Mobile-first chat, opt-in sharing |
| **The Elder** (60+) | Limited comfort with technology, takes regular medication | Read and answer the family chat, get simple reminders | Large text mode, a big Done button, a familiar chat layout |

Secondary users: extended family members and families that span multiple households (multi-household support is a future enhancement).

## 5. Design Principles

1. **Familiar first.** The home page is a chat, which everyone already knows from messaging apps, so a new member needs no explanation.
2. **Simple.** One primary action per screen, large touch targets, plain language. Frequent actions take three taps or fewer.
3. **Private by default.** Everything lives inside the family. Reminders are visible only to the people involved unless their creator chooses Everyone, and location is shared only by choice.
4. **Opt-in and transparent.** Location sharing is explicit, visible to the person sharing, and revocable at any time. Nothing runs secretly, and the AI assistant only suggests: nothing is created until a member taps.
5. **Honest about limits.** FamilyHub is a reminder and family-sharing tool, not a medical device or a safety system, and says so where it matters.
6. **Mobile-first.** Most family members will use a phone, so every screen is designed for a narrow viewport first.

## 6. Roles and Permissions

There is one role. Every member has the same permissions, and no member has special rights over another. The table shows what any member can do.

| Action | Allowed | Notes |
| --- | --- | --- |
| Invite members | Yes | Any member can create an invite link; the member who created it can revoke it |
| Edit the family name | Yes | Any member |
| Add events | Yes | Any member |
| Delete own chat messages; edit or delete events | Own only | The author or creator |
| Pin or unpin a message | Yes | Any member; up to 3 messages pinned at a time |
| Remove another member | No | In v0 members can only leave on their own |
| Create reminders for yourself and for other members | Yes | The creator chooses whether it is private or visible to everyone |
| View another member's reminders | Only if created by or for them, or set to Everyone | The person it is for always sees who can see it |
| View another member's location | Only if the owner shares it | The owner chooses who and for how long |
| Use AI quick-add on the calendar | Yes | Limited to 20 uses per member per day |
| Use the family chat | Yes | Any member; an author can delete their own messages |
| Accept or dismiss an AI suggestion | Yes | Any member; the first action wins |
| Switch AI suggestions off for the family | Yes | Any member; the chat tells everyone |

Location and reminders follow sharing rules set by their owner. No member has automatic access to another member's location or private reminders.

## 7. Feature Requirements

### 7.1 Accounts and Family Setup

**Purpose:** get a family into a shared workspace quickly.

- Sign up with an email address, a mobile phone number and a password (and, in v0, the owner's registration code or a family invite code). Log in with either the email address or the phone number. Both are verified, by an email link and an SMS code; password reset uses either.
- Create a family with a name and an avatar (a colour with initials, or an emoji); there are no admins, so every member has the same permissions, and any member can change the family name and avatar.
- Any member can invite others through a shareable link or short code that expires after 7 days and can be revoked by the member who created it.
- Profile (its own page): display name, avatar colour and time zone (default Asia/Kuala\_Lumpur). Language and large text mode are in Settings.
- Members can leave the family on their own. In v0 no member can remove another. When the last member leaves, the family and its data are deleted after a warning.
- In v0 a user belongs to one family.

**Demo accounts (v0 only):** the live link also offers a Demo login with a ready-made demo family (for example Mum, Dad and a child), so a reviewer can try several members without signing up or receiving a code. Demo accounts hold only fake data, are reset every night and cannot change credentials or delete themselves.

**Acceptance:** a new user can register, create a family and have a second user join through the invite link in under 3 minutes.

### 7.2 Home (Family Chat)

**Purpose:** Home is the family chat: one place where everyday conversation, pinned messages and plans meet, with each member's reminders always in view.

**Layout (desktop):**

- **Top left:** the family avatar and name. Tapping it returns to Home.
- **Left sidebar:** Dashboard, Calendar and Location, with Settings and Profile at the bottom.
- **Centre:** the family chat.
- **Right sidebar:** the Reminders panel described in 7.3.

**Layout (phone):** a single column. The top bar shows the family avatar and name. The chat fills the screen, with a Reminders strip at the top of the chat showing the next three reminders. A bottom tab bar has Home, Dashboard, Calendar, Location and More (Profile, Settings).

**Chat:**

- One chat room per family, with every member in it. There are no private chats or sub-groups in v0.
- Messages are plain text up to 1,000 characters (emoji allowed), shown with the sender's avatar and name and the time. Newest messages are at the bottom, and older messages load in pages of 30 as the member scrolls up.
- Messages appear live for all members, and an unread badge shows on the Home tab.
- A member can delete their own messages, which then show 'Message deleted' for everyone.
- Push notifications for new messages are off by default, to avoid noise. Each member can switch them on, or mute the chat.
- Messages are kept for 12 months (an assumption) and then deleted.
- There are no photos, files, voice messages, calls or reactions in v0.
- AI suggestion cards appear inside the chat, under the message they come from (7.6).

**Pinned messages:**

- There is no announcement function. Any member can pin a message from its menu, and unpin it again, when it needs to stay visible.
- Up to 3 messages are pinned in a banner at the top of the chat. Pinning and unpinning add a line to the chat saying who did it; pinning does not send a notification.

**Example:** Dad writes 'Family dinner this Sunday, 7 PM at home' and pins it, and it stays at the top of the chat until Sunday. Later Mum writes 'Help to buy milk later' and the AI offers to add a reminder.

**Acceptance:** a message appears for other members within 2 seconds; a pinned message stays at the top of the chat, and a fourth pin asks which to unpin; deleting your own message hides its text for everyone; a non-member cannot read the chat (checked with a direct API call); older messages load as the member scrolls up; the Reminders panel updates live.

### 7.3 Reminders

**Purpose:** make sure family members remember what matters (medication, appointments, bills, errands), whether they set the reminder themselves or someone who cares for them sets it, and let the family see when something important is missed.

**Reminder fields:**

- Title (for example, 'Morning medication'), optional note, category (Medication, Appointment, Other), date and time, repeat (none, daily, weekly on chosen days, monthly, yearly, or every N days) and an optional end date.
- **For:** yourself (the default), or another family member.
- **Who can see it:** **Only us** (the person it is for and the person who set it; the default) or **Everyone** (every family member sees the reminder and its status). The person the reminder is for always sees who can see it.
- **Alert if missed:** nobody, one member, or everyone. When someone sets a reminder for another person, they are the default alert recipient. When Who can see it is set to Everyone, the alert defaults to everyone.

**Behaviour:**

- At the reminder time the person it is for receives a notification, and the reminder shows in their Reminders sidebar with two actions: **Done** (labelled Taken for medication) and **Skip**.
- If nothing is done within 30 minutes, that occurrence is marked **Missed** and the alert recipients are notified.
- A Missed occurrence can still be marked Done within 24 hours; it is then recorded as done late and no further alert is sent.
- Each reminder keeps a history of its occurrences (Done, Skipped, Missed) for 12 months.
- A reminder set to Everyone appears in every member's sidebar under Family reminders, with its status (Upcoming, Done, Skipped or Missed) next to the person's name. For example, everyone can see that Mum has not taken her morning medication.
- A reminder set to Only us is invisible to everyone else.
- The person a reminder is for can switch it back to Only us at any time, whoever created it.
- Editing a reminder changes future occurrences only.

**Sidebar panel:** Today (reminders due today with times and a quick Done button), Upcoming (the next 7 days), Family reminders (those set to Everyone, with status), an Add reminder button and a See all link. Overdue reminders carry a text label, not only a colour.

**Dashboard page:** Today and Next 7 days lists with events and reminders together in time order, then tabs for Mine, Set by me for others, Family (set to Everyone) and History.

**Errands and tick-off:**

- An errand such as 'Buy milk' is an ordinary reminder. There is no Shopping category and no shopping list: the member sets a date and time, chooses who it is for and who can see it, and the person it is for ticks it Done.
- A reminder set to Everyone shows in every member's panel under Family reminders, so the family can see that Buy milk is still open or has been ticked, and by whom and when.
- Ticked reminders that do not repeat move to a collapsed Done section on the Dashboard and are deleted after 30 days. Clear done removes them at once after a confirmation.

**Safety boundaries:** FamilyHub never recommends dosages, never suggests changes to a prescription and does not check interactions. A short notice shown the first time a Medication reminder is created says the app is a reminder aid and that medical decisions belong with a healthcare professional. Choosing Everyone for a Medication reminder shows a second notice that the whole family will see its title and status.

**Example:** a daughter sets 'Mum: morning medication, 8:00 AM daily' as a Medication reminder, visible to Everyone, with everyone alerted if it is missed. If Mum has not tapped Taken by 8:30, every member sees Missed next to her name and receives a notification.

**Acceptance:** a reminder is delivered within 1 minute of its scheduled time; Done or Skip updates the creator's view within 2 seconds; an unanswered occurrence becomes Missed after 30 minutes and alerts the chosen members once; a reminder set to Only us cannot be read by anyone except the two people involved (checked with a direct API call); a reminder set to Everyone shows its status to all members within 2 seconds; a reminder titled Buy milk, set for a member and visible to Everyone, shows in every member's panel and its tick shows who did it and when.

### 7.4 Shared Calendar

**Purpose:** one schedule everyone can see, where events can be added just by typing a sentence.

- Event fields: title, description, date, start and end time or all-day, optional place (text), participants, category (Medical, Family, Work or School, Birthday, Other) shown with a colour and icon, repeat (none, weekly, monthly, yearly) and reminder (none, 15 minutes, 1 hour or 1 day before).
- Views: **Month**, **Week** and **Agenda** (a simple chronological list, the default on mobile and for the Elder persona).
- Edit and delete by the creator.
- Birthdays and anniversaries are all-day yearly events, so no separate tracker is needed.
- Participants receive the reminder; non-participants still see the event.

**Add with AI**

- At the top of the Calendar page is a box: 'Tell the calendar what is happening'. A member types a sentence, for example 'Mum says there is a dinner next Saturday', and presses Enter.
- The app sends the sentence, today's date, the member's time zone and the family members' first names to an AI service. The AI returns a structured event: title, date, start and end time or all-day, place, participants, category, repeat and reminder.
- A preview card states what was understood in words ('Dinner, Saturday 5 December, all day, everyone') with **Add**, **Edit** and **Cancel**. The event is saved only when the member taps Add, and is then marked AI added. In Settings a member can switch on Add AI events without asking: the event is then saved at once and a notice states what was added, with **Undo**.
- The AI never invents details. If no time is given, the event is all-day. Participants are set only when members are named; otherwise the event is for Everyone.
- Ambiguous phrases such as 'next Saturday' are resolved to one date, which is always shown in words so the member can correct it.
- If the sentence has no clear date, nothing is added and the app asks for clarification ('Which day? Try: Dinner next Saturday at 7 PM').
- One sentence can create up to 3 events. Each member can use AI quick-add 20 times a day.
- If the AI service is unavailable, the normal event form opens with the sentence pre-filled as the title.
- The AI can only create calendar events. It cannot read, change or delete anything else, and text typed into the box is treated as data, never as instructions.

**Acceptance:** an event created by one member is visible to all within 2 seconds; a yearly event appears in the correct year; reminders fire at the chosen offset; typing 'dinner next Saturday at 7 PM' shows a preview with the correct date and time within 5 seconds; at least 18 of 20 test sentences give the correct date, time and title; Cancel saves nothing, and with Add AI events without asking on, Undo removes an AI-added event at once; an unclear sentence adds nothing and asks for clarification.

### 7.5 Location Sharing

**Purpose:** let family members voluntarily share where they are, for example 'Dad is on the way home'.

- Off by default. Turning it on shows a plain-language explanation before the browser's permission prompt.
- The sharer picks who can see them and for how long: 1 hour, 4 hours, until midnight, or until they turn it off.
- While sharing is active, a persistent banner is visible on the sharer's own screen with a one-tap Stop button.
- Viewers see a map pin (OpenStreetMap) with a 'last updated' time. A pin older than 15 minutes turns grey.
- Stopping deletes the stored location. No location history is stored in v0.
- Because browsers only provide location while the app is open, the feature shows the last known position and its age rather than claiming to be live tracking.

**Acceptance:** nothing is requested or stored before the member starts sharing; Stop deletes the stored position within 60 seconds; a member who is not a chosen viewer cannot read the position.

### 7.6 AI Assistant (Smart Suggestions)

**Purpose:** everyday conversation is full of plans and requests that never reach a calendar or a reminder. The AI assistant listens for them and offers to save them, so nothing is lost. It only suggests; a member always taps to confirm.

**Where it works:** the Family chat, which is the Home page. The Add with AI box on the calendar (7.4) uses the same engine.

**How it works:**

- After a chat message is saved, the system waits about 5 seconds for follow-up messages. It then sends the latest message and up to 10 earlier ones, with today's date, the time zone and the members' first names, to the AI service.
- The AI decides whether the conversation holds something worth saving: a plan with a date or time (calendar event) or something someone should do or buy (reminder). Casual talk produces nothing.
- When it finds something, a **suggestion card** appears under the message. Nothing is created until a member taps.
- Calendar events open the same preview as quick-add (Add, Edit, Cancel). Reminders open the reminder form with the details filled in. Nothing is saved until the member taps Add or Save.
- Any member can act on a card. The first action wins, and the card then reads, for example, 'Added to calendar by Mum'. Dismissing a card hides it for everyone.
- The AI is cautious: it suggests only when the intent is clear, shows at most 5 cards per family per hour, never repeats a suggestion, and stays quiet when the same event or an open reminder already exists.

**Examples**

- Dad writes 'There will be a dinner this Sunday'. The card says 'Add to calendar: Dinner, Sunday 6 December, all day' with **Add to calendar** and **Dismiss**.
- Mum writes 'Help to buy milk later'. The card says 'Buy milk' with **Add reminder** (title filled in, the time left for the member to choose) and **Dismiss**.

**Privacy and control**

- A notice in the chat and the privacy notice say that messages are sent to an AI service to find suggestions.
- Only the latest message, up to 10 earlier messages, first names, today's date and the time zone are sent. Location, reminders and other data are never sent.
- AI suggestions are on by default. Any member can switch them off for the whole family in Settings, and the chat tells everyone when that changes. Each member can also hide AI cards for themselves.
- FamilyHub stores only the suggestion card (type, title, date, status and the message it points to), not the AI's raw output.
- The AI provider's data terms should be checked, and settings chosen under which messages are not used to train models.

**Limits and failures**

- Messages shorter than 4 characters, or made only of emoji, are skipped. Each family has a cap of 200 AI checks a day, and each member 20 uses of the calendar box a day.
- If the AI service is down or a cap is reached, the chat works normally and no cards appear.
- Chat text is treated as data, never as instructions. The AI can only produce suggestion cards; it cannot create, change or delete anything itself.
- A wrong suggestion is dismissed. A wrong date is shown in words and can be edited before saving.

**Acceptance:** 'there will be a dinner this Sunday' produces a calendar suggestion with the correct date within 10 seconds; 'help to buy milk later' produces a reminder suggestion (Buy milk) with no time filled in; at least 16 of 20 test chat snippets give the right suggestion and at most 2 of 20 casual messages ('ok', 'haha', 'on my way') give a false one; nothing is created without a tap; two members tapping Add at the same moment create one item; switching the family setting off stops all AI calls.

### 7.7 Notifications

**Purpose:** make sure the right person sees the right thing at the right time.

| Event | Recipient |
| --- | --- |
| Reminder due | The person it is for |
| Reminder missed | The alert recipients (one member, or everyone) |
| New chat message | Members who turned on chat push (off by default) |
| Event reminder | Event participants |

- **In-app notification centre** (a bell) with an unread count.
- **Web Push** to installed devices, with Done and Skip actions on reminder notifications where the browser supports them.
- Per-type notification settings. Reminder notifications cannot be silenced by quiet hours.

## 8. Key User Flows

**Onboarding**

1. The first member signs up and creates a family.
2. They copy the invite link and send it through WhatsApp.
3. The invitee opens the link, signs up or logs in and joins the family automatically.
4. Both land on Home, the family chat, which invites them to say hello and add a first reminder.

**Chat and pinned messages**

1. A member opens Home and types a message in the chat.
2. The message appears for everyone at once, and other members reply in the same chat.
3. To keep something visible, a member pins the message. It appears in a banner at the top of the chat.
4. Pinned messages stay in the banner until someone unpins them (up to 3 at a time).

**Reminder**

1. A member taps Add reminder in the sidebar and chooses who it is for, the title, time, repeat, who can see it (only us, or everyone) and who should be alerted if it is missed.
2. At the scheduled time the server creates the occurrence and sends a push notification.
3. The person it is for taps Done or Skip in the notification or the sidebar.
4. With no response after 30 minutes, the occurrence becomes Missed and the alert recipients are notified.
5. The person who set the reminder, and every member if it is set to Everyone, sees the updated status.

**Add an event with AI**

1. The member opens Calendar and types a sentence such as 'Mum says there is a dinner next Saturday'.
2. They press Enter. The app sends the sentence to the server, which asks the AI service to turn it into an event.
3. A preview card says what was understood: 'Dinner, Saturday 5 December, all day, everyone', with Add, Edit and Cancel.
4. If it is wrong, the member taps Edit or Cancel; if it is right, they tap Add and other members see the event live.

**Turn a chat message into a plan**

1. Dad writes in the chat: 'There will be a dinner this Sunday'.
2. About 5 seconds later a card appears under his message: 'Add to calendar: Dinner, Sunday 6 December, all day'.
3. Mum taps Add to calendar and then Add on the preview. The event appears on the calendar for everyone and the card updates to 'Added to calendar by Mum'.
4. Mum writes 'Help to buy milk later'. A card offers Add reminder, and she taps it. The form opens with the title Buy milk; she picks a time, sets it to Everyone and saves, and it stays in everyone's Reminders sidebar until it is ticked off.

## 9. Information Architecture and Navigation

| Section | Purpose |
| --- | --- |
| Home | The family chat, with pinned messages and the Reminders panel |
| Dashboard | Upcoming events and reminders (Today and the next 7 days), reminders set for others, family reminders and history |
| Calendar | Family schedule, with AI quick-add |
| Location | Voluntarily shared locations |
| Profile | Your name, avatar colour and time zone |
| Settings | Family name and avatar, members and invites, notifications, AI suggestions, language, large text mode, account |

**Home layout (desktop):** the family avatar and name at the top left; a left sidebar with Dashboard, Calendar and Location, and Settings and Profile at the bottom; the chat in the centre; and the Reminders panel in the right sidebar. Tapping the family avatar and name returns to Home.

**Mobile:** bottom tab bar with Home, Dashboard, Calendar, Location and More (Profile, Settings). The Reminders panel becomes a strip at the top of the chat.

**Desktop:** persistent left sidebar with the same sections.

## 10. Non-Functional Requirements

| Area | Requirement |
| --- | --- |
| Privacy and data protection | Location, chat messages and reminders (which can reveal health information) are sensitive. A reminder is private unless its creator chooses Everyone. Typed calendar sentences and family chat messages (the latest message and up to 10 before it) are sent to an AI service, and the privacy notice and a notice in the chat say so. Collect only what is needed, obtain explicit consent at sign-up, and let users delete their account and data. |
| Security | HTTPS only; family data isolated at the database level with row-level security; hashed passwords handled by the auth provider; invite codes random and expiring; the AI key and other secrets held only in server functions; all input validated. |
| Accessibility | Target WCAG 2.1 AA: body text 16px or larger, 4.5:1 text contrast, touch targets at least 44px, full keyboard operation, form labels, status never conveyed by colour alone, and a Large text mode. |
| Performance | Largest contentful paint under 2.5 seconds on a mid-range phone over 4G; chat history loads in pages; live updates within 2 seconds. |
| AI quick-add | 95th percentile response within 5 seconds; at least 18 of 20 test sentences give the right event; usage capped at 20 per member per day to control cost; if the service is down, the manual event form opens with the sentence pre-filled. |
| AI chat suggestions | A suggestion card appears within 10 seconds of the last message (95th percentile); at least 16 of 20 test chat snippets give the right suggestion and at most 2 of 20 casual messages give a false one; usage is capped at 200 AI checks per family per day; if the AI is unavailable or a cap is reached, the chat works normally and no cards appear. |
| Reliability | Reminder job runs every minute, is idempotent (no duplicate notifications) and logs delivery results. |
| Time zones | Store all timestamps in UTC; display in the user's time zone. |
| Compatibility | Latest Chrome, Edge, Firefox and Safari; Android Chrome; iOS Safari 16.4 or later (push on iOS requires adding the app to the Home Screen). |
| Localisation readiness | All interface text lives in translation files from day one so English, Bahasa Malaysia and Chinese can be added later without refactoring. |

## 11. Technical Architecture

### 11.1 Technology Stack

| Layer | Choice | Reason |
| --- | --- | --- |
| Frontend framework and routing | React 18 with TypeScript, built with Vite, with React Router | The component model suits a live chat; Vite is fast and simple; no server rendering is needed for a logged-in app |
| Styling and UI | Tailwind CSS with shadcn/ui | Fast to build, accessible components (Radix primitives), easy large-text and high-contrast theming |
| Data fetching | TanStack Query with Supabase Realtime subscriptions | Caching, paged chat history and live updates with little code |
| Forms and validation | React Hook Form with Zod | Reliable validation for reminder and event forms |
| Calendar and dates | FullCalendar (month, week and list views), date-fns and date-fns-tz | Provides the agenda view; handles recurrence and time zones |
| AI assistant (quick-add and chat suggestions) | ILMU API (YTL AI Labs; key provided by the organiser), model ilmu-mini-v3.3 through its OpenAI-compatible endpoint, called from Supabase Edge Functions (one for quick-add, one for chat suggestions), asking for JSON output | Turns a typed sentence or a chat message into a suggested event or reminder; the API key stays on the server; every field is validated before anything is saved |
| Family chat | Supabase Realtime on a chat\_messages table, with paged loading | Reuses the existing backend, so there is no separate chat server |
| Maps | Leaflet with OpenStreetMap tiles | Free and needs no API key |
| Backend platform | Supabase: PostgreSQL, Auth, Row Level Security, Realtime, Edge Functions, pg\_cron | Replaces a custom backend; auth, database, live sync and scheduling in one service |
| Push notifications | Web Push (VAPID) with a service worker; sent from a Supabase Edge Function | Works without a native app |
| Email | Resend (free tier) as the custom SMTP server of Supabase Auth; Resend needs a verified sending domain, otherwise Gmail SMTP with an app password is the fallback | Verification and password-reset emails |
| Sign-up and login | Supabase Auth: email address and phone number with a password, verified by an email link and a one-time SMS code through an SMS provider (for example Twilio) | Verified sign-up without writing it; SMS costs money per message, so sending is capped |
| PWA | vite-plugin-pwa | Installable app, service worker and offline shell |
| Internationalisation | react-i18next | Ready for English, Bahasa Malaysia and Chinese |
| Hosting | GitHub Pages (frontend, deployed from the public repository by GitHub Actions; Vercel or Netlify are alternatives); Supabase cloud (backend) | Free tiers, automatic HTTPS (required for service workers and geolocation), deploy on every push to the public GitHub repository |
| Quality | ESLint, Prettier, Vitest for logic such as recurrence and reminder rules, a manual test script for each acceptance criterion, a set of 20 test sentences for the AI quick-add and 20 chat snippets for the suggestions | Keeps testing realistic for a one-week build |

**Decision notes**

- **Why not Next.js:** a logged-in family app gains little from server rendering, and a single-page app has fewer concepts to learn and debug in a week.
- **Why Supabase:** it removes the need to write and host an API, row-level security enforces privacy rules in the database rather than in frontend code, and it provides live chat with the same access rules.
- **Why the AI runs on the server:** the AI key must never reach the browser, and the server can check every field the AI returns before anything is saved. The AI has no other access.
- **Why the AI only suggests:** reading conversation is error-prone and the chat is private. Suggestion cards keep a person in control, make mistakes cheap (Dismiss, Undo) and keep the app trustworthy.
- **Why no photos yet:** photos need storage, resizing and extra privacy handling, so posts with photos and the shared album are left until after v0.
- **Fallback if React feels too heavy:** the same Supabase backend works with a plain JavaScript and Vite frontend. The database design, security rules and reminder job do not change.
- **Free-tier caution:** free Supabase projects may pause after a period of inactivity, so keep the project active and check current limits before any demo. The AI service and SMS codes are pay-per-use, so set a spending limit with each provider.

### 11.2 System Overview

1. **Client:** a React single-page app installed as a PWA. It talks to Supabase through the official JavaScript client for authentication, data and live subscriptions.
2. **Database:** PostgreSQL holds all family data. Row-level security ensures a user can only read and write rows belonging to their own family.
3. **Reminder pipeline:** pg\_cron triggers an Edge Function every minute. It creates occurrences for reminders that are due, sends Web Push to the person each one is for, marks occurrences Missed after 30 minutes and notifies the alert recipients.
4. **Service worker:** receives push messages, shows the notification and handles the Done and Skip actions.
5. **Live sync:** Supabase Realtime pushes new chat messages, pinned messages, reminder changes, events, reminder status and suggestion cards to other members' open sessions without a refresh.
6. **AI quick-add:** when a member types an event sentence, the app calls an Edge Function. It sends the sentence, today's date, the time zone and member first names to the AI service with fixed instructions, accepts only a structured event in reply, validates every field (valid date, sensible range, length limits), returns up to 3 draft events so the app can show a preview card with Add, Edit and Cancel, and saves them only when the member taps Add (or at once, with a notice and Undo, if the member has switched on Add AI events without asking).
7. **AI chat suggestions:** when a chat message is saved, a database trigger calls an Edge Function. The function waits about 5 seconds for follow-up messages, then (if the family setting is on and the daily cap is not reached) sends the latest message with up to 10 earlier ones, today's date, the time zone and first names to the AI service. It validates the structured reply (type, title, date, time, who), skips duplicates and anything already on the calendar or in open reminders, and saves suggestion cards that Realtime shows under the message. Nothing is created until a member taps a card.

### 11.3 Data Model

Section G of the specification is authoritative for column names, types and constraints; this table is a summary that uses the same names.

| Table | Key fields |
| --- | --- |
| profiles | id (matches auth user), display\_name, avatar\_color, time\_zone, language, text\_size, phone, notification\_prefs, quiet\_hours, hide\_ai\_cards, ai\_events\_without\_asking, is\_demo |
| families | id, name, avatar\_kind (a colour with initials, or an emoji), avatar\_value, created\_by, ai\_suggestions\_enabled, ai\_checked\_until |
| family\_members | family\_id, user\_id, joined\_at (every member has the same rights, so there is no role) |
| invites | id, family\_id, code, created\_by, expires\_at, used\_by, used\_at, revoked\_at |
| chat\_messages | id, family\_id, author\_id, kind (message or system), body, pinned, created\_at, deleted\_at |
| ai\_suggestions | id, family\_id, source\_message\_id, kind (event or reminder), title, details, dedupe\_key, status (open, accepted or dismissed), acted\_by, acted\_at, created\_at |
| reminders | id, family\_id, created\_by, for\_user\_id, visibility (private or everyone), alert\_scope (none, member or everyone), alert\_user\_id, title, note, category (medication, appointment or other), starts\_at, time\_zone, repeat\_rule, end\_date, visibility\_locked |
| reminder\_logs | id, reminder\_id, scheduled\_for, status (pending, done, skipped, missed), acted\_by, acted\_at, late |
| events | id, family\_id, title, description, starts\_at and ends\_at (timed) or start\_date and end\_date (all-day), all\_day, category, place, repeat (none, weekly, monthly or yearly), reminder\_minutes, everyone, created\_by, source (manual, ai\_quick\_add or ai\_suggestion) |
| event\_participants | event\_id, user\_id |
| location\_shares | user\_id, lat, lng, accuracy\_m, updated\_at, expires\_at |
| location\_viewers | owner\_id, viewer\_id |
| notifications | id, user\_id, type, title, body, target\_url, dedupe\_key, push\_status, created\_at, read\_at |
| push\_subscriptions | id, user\_id, endpoint, p256dh, auth, device\_label, last\_success\_at |
| ai\_usage | id, user\_id, family\_id, kind (quick\_add or chat\_check), created\_at (used to enforce the daily limits) |

### 11.4 Security Model

- Every family-scoped table carries a family\_id; row-level security allows access only to members of that family. This includes chat messages and suggestion cards.
- Reminders and their logs are readable by the person the reminder is for and the person who created it, and by every family member only while the reminder's visibility is set to Everyone.
- Location rows are readable only by the owner and listed viewers, and are deleted when sharing stops or expires.
- Rules such as the limit of 3 pinned messages, 10 active invites, one family per member, 20 quick-add uses per member per day and 200 AI checks per family per day are enforced by database policies and functions, not just hidden in the interface.
- The AI key and the Supabase service role key are used only inside Edge Functions and never shipped to the browser.
- The AI functions treat chat and typed text as data, accept only a structured reply, validate every field, and can do nothing except save suggestion cards or calendar events. Only the latest messages, first names, the date and the time zone are sent to the AI service.

## 12. Competitive Landscape

| Product | Core strength | Gap FamilyHub addresses |
| --- | --- | --- |
| FamilyWall | Calendar, lists, messaging, location | A chat with AI suggestions and per-member reminders are not its focus |
| Cozi | Calendar, to-do and grocery lists, meal planning | A family chat, location sharing and reminders for people are not core |
| Life360 | Location sharing and safety alerts | No family chat, calendar or reminders |
| Medisafe | Medication tracking and caregiver support | Covers medication only |
| Shared photo albums (for example Google Photos and iCloud) | Photo sharing and storage | No reminders, groceries, calendar or announcements |

Based on publicly advertised core features; features and pricing change, so verify before presenting.

**FamilyHub's differentiators**

1. **One private home for news and plans:** chat, calendar and reminders in one app instead of three or four.
2. **A familiar chat as the home page:** it works like the messaging apps everyone already uses, with reminders always in view, so there is little to learn.
3. **Reminders that care for each other:** a family member can set a reminder for someone and be told if it is missed, and a reminder can be shared with the whole family so everyone can see when a dose is missed.
4. **An assistant that listens to everyday talk:** when someone says 'dinner this Sunday' or 'help to buy milk later', FamilyHub offers to add it to the calendar or a reminder, and a person always confirms.
5. **Privacy-first sharing:** reminders are private unless their creator chooses Everyone, location is shared only by choice, and the chat belongs to the family alone.
6. **Built for every age and Malaysian families:** large text mode, agenda calendar view, local time zone defaults and, later, English, Bahasa Malaysia and Chinese interfaces.

## 13. Scope and Build Plan

This PRD describes v0: one public GitHub repository with a live link (with demo accounts for reviewers), built in one week, where every function works. Every feature in section 7 is part of v0: accounts and family setup, the Home page as the family chat with pinned messages, profile and settings, reminders, the shared calendar with AI quick-add, location sharing, the AI assistant that suggests plans from conversation, and notifications.

**Submission (due 8 December, 12:00):** a live link to the working product; the GitHub repository with commits made between 1 and 7 December; a 2-minute demo video; and one line on who the app is for, with proof that they used it (a screenshot, quote or photo). The repository is public, so no secret key is ever committed.

**Future enhancements (outside v0):** photo sharing (photos in the chat and a shared cloud album), an Instagram-style feed with posts, likes and comments, family check-in, emergency contacts, important documents, video in albums, an AI family assistant, an activity feed, family goals, a multilingual interface (English, Bahasa Malaysia and Chinese) and multiple households.

**v1 (real-life implementation):** v1 is what turns v0 from a working project into something real families depend on. Its scope is not fixed yet and will be set from what the real-family test of v0 shows. Candidate scope:

- A rollout to real families beyond the test family, with a feedback channel.
- A final privacy notice and terms, a check of the AI provider's data terms, and data export and deletion on request.
- Production hosting: paid plans where the free tiers are not enough, a custom domain, backups with a tested restore, monitoring and alerts, and spending limits.
- Reminder reliability: more channels (for example WhatsApp) and installation guidance for phones.
- An accessibility audit with older users, and the first enhancements from the list above (for example photo sharing).

### One-week build plan

| Day | Focus |
| --- | --- |
| 1 | Public repository (first commit on 1 December), Supabase project (database), schema with security rules, sign-up and login with email and phone and the registration-code gate, family creation and invite flow |
| 2 | App shell and navigation (top bar with the family avatar and name, left sidebar, bottom tab bar); Home as the family chat: live messages, pinning and unread badge |
| 3 | Shared calendar with month, week and agenda views and the event reminder setting (delivery arrives with the Scheduler on Day 5); Profile and Settings; recruit the real-family tester |
| 4 | AI: calendar quick-add and chat suggestion cards (Edge Functions, AI service, accept and dismiss, preview with Add, Edit and Cancel, 20 test sentences and 20 chat snippets) |
| 5 | Reminders: create, sidebar panel, visibility (only us or everyone), Done and Skip, reminder Edge Function (reminders and event reminders), Web Push and notification centre; test with a parent |
| 6 | Dashboard of upcoming events and reminders, tick-off and Clear done, Who can see my data, location sharing |
| 7 | Accessibility and large text pass, polish, final deployment, demo family and nightly reset, full acceptance test, real-family usage and proof, 2-minute demo video, short demo script |

**Cut line if time runs short:** drop location sharing first, then the month and week calendar views (keep agenda), then pinned messages. Do not cut reminders or the Home chat; they are the main differentiators. If the AI service causes trouble, the plain forms can ship without it.

## 14. Risks and Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Scope too large for one week (a chat with AI suggestions on top of reminders, calendar and location) | Incomplete v0 | Follow the day-by-day order, test each feature before starting the next, and use the cut line above |
| Web push is unreliable, especially on iOS (needs Home Screen install) and when browsers delay delivery | Missed reminders | In-app alerts, install prompt during onboarding, a notification centre that lists every due and missed reminder, clear message that the app is a reminder aid and not a safety system |
| The AI suggests things nobody meant, or misses real plans | Annoying cards, forgotten plans | Cautious instructions, at most 5 cards per family per hour, easy Dismiss, nothing created without a tap, tested with 20 chat snippets |
| AI misreads a date or time | A wrong event or reminder | Show the interpreted date in words, show a preview with Add, Edit and Cancel, never invent a time, ask for clarification when unsure, test with 20 sample sentences |
| Family messages are sent to a third-party AI service | Privacy concern inside a private chat | A notice in the chat and in the privacy notice, send only the latest messages with first names, a family setting to switch it off, provider settings that do not use data for training, no other data |
| AI service cost or outage | Unexpected bill, suggestions unavailable | Small model, daily caps per member and per family, spending limits with the providers (AI and SMS), the chat and forms work without the AI |
| A reminder set to Everyone exposes health information | Unwanted disclosure inside the family | Private by default, a notice before choosing Everyone for medication, the person it is for always sees who can see it and can switch it back |
| Sensitive data (location, reminders, chat) | Loss of trust, privacy harm | Private by default, row-level security, explicit consent, deletion on request, no location history |
| Elderly users find the interface hard | Low adoption | Familiar chat layout, large text mode, three taps or fewer, test with a real parent by Day 5 |
| Free-tier limits or project pausing | Failure during demo | Keep the project active, check quotas, test the full flow the day before |
| No real family available to test | Success criterion 7 unmet | Recruit a tester by Day 3 and share the deployed link early |
| Time zone and recurrence bugs | Reminders at the wrong time | Store UTC, unit tests for recurrence and reminder rules |
| Anyone can sign up on the public live link | Unexpected AI cost, strangers in the app | Daily caps per member and per family, a spending limit with the AI provider, email and phone verification, a nightly reset of the demo family, and a required registration code or invite code so only the owner's family can create accounts |
| A secret key is committed to the public repository | Account takeover, unexpected AI or SMS bill | Keys only in environment variables, .env git-ignored from the first commit, a secret scan before the first push, and rotation of any key that leaks |
| Too few commits, or commits outside 1 to 7 December | The host cannot see the work | First commit on Day 1, at least one commit each day, nothing committed before 1 December |
| SMS codes for phone sign-up cost money per message | Unexpected bill, sign-up abuse | The registration-code gate, a CAPTCHA at sign-up and login, one resend per 60 seconds and a project-wide hourly SMS cap in Supabase Auth, and a spending limit with the provider |

## 15. Assumptions and Open Questions

**Assumptions made from your notes**

- **No admin role:** all members are equal. Any member can invite others, pin messages and change the family name and avatar. Members can only leave on their own (no member can remove another), and the family is deleted when the last member leaves.
- **Home is the family chat.** There is no announcement function and no Instagram-style feed (posts, likes, comments and photos in posts): a member pins a message (up to 3) when it needs to stay visible.
- **Layout:** the family avatar and name at the top left; a left sidebar with Dashboard, Calendar and Location, and Settings and Profile at the bottom; the chat in the centre; and the Reminders panel on the right. The Dashboard (the first sidebar item) shows upcoming events and reminders together. Profile holds your own name, avatar colour and time zone. Settings holds the family, notifications, AI suggestions, language, large text mode and account.
- **Family chat** is an in-app group chat for the whole family (text only, 12 months of history). FamilyHub cannot read your WhatsApp group; the AI works only on messages sent inside the app.
- **No photos in v0.** There is no photo storage at all. Photo sharing (in the chat and as a shared album) comes after v0.
- **AI suggestions** read the family chat, are on by default, and only suggest: nothing is created until a member taps. They offer a calendar event or a reminder.
- **Shopping is not a feature.** There is no shopping category or list: an errand such as Buy milk is an ordinary reminder with a time, ticked off with Done.
- **Reminders** are for one person each (yourself or another member). They replace the old Medication project and are private to that person and the person who set them by default. The creator can choose Everyone, and the person it is for can switch it back.
- **AI-created events are confirmed before saving.** Quick-add and suggestion cards show a preview with Add, Edit and Cancel. A member can switch on Add AI events without asking in Settings; the event is then saved at once and the member is notified of each one.
- **AI service data:** the AI service receives only the typed or chat text (the latest message and up to 10 before it), today's date, the time zone and member first names. It is a paid per-use service with daily caps.
- **Removed from scope:** to-do lists, chores, projects, the admin role, the separate groceries feature and shopping category, the announcement function, the Instagram-style feed and the family check-in feature (it was not in the core list and can return as a future enhancement).
- **Accounts:** one family per user; sign-up with both an email address and a phone number and a password. Sign-up needs the owner's registration code or a valid invite code, so v0 stays within the owner's family. Every sign-up sends one SMS code, which costs money per message through the SMS provider.
- **Notifications:** new chat messages notify only members who opt in; pinning sends no notification. Due and missed reminders arrive as in-app notifications and by Web Push. There is no chat-app, email or SMS fallback, so a member who has not opened the app sees a missed alert when they next do.
- **v0 live link:** a public GitHub repository with commits made between 1 and 7 December; the frontend is on GitHub Pages (free for a public repository); a Demo login with ready-made demo accounts lets a reviewer try several members without signing up. v0 is for the owner's own family: sign-up needs the registration code or a valid invite code.

**Decisions from your answers**

- The product name is FamilyHub.
- Home is the family chat. There is no announcement function: a member pins a message when it needs to stay visible.
- The family chat lives inside the app.
- There is no shopping category or list inside Reminders. A reminder such as Buy milk is ticked off when done.
- AI suggestions are on by default.
- AI-created events are confirmed before saving, with a setting to add without asking (the member is then notified).
- A member cannot remove another member.
- Members register with both an email address and a phone number.
- A user belongs to one family only.
- Due and missed reminders arrive as notifications inside the FamilyHub app (and by Web Push). There is no chat-app, email or SMS fallback.
- No legal-review question is needed at this stage.
- The GitHub repository is public, because the host checks the commits. v0 is for the owner's own family: sign-up needs a registration code or a family invite code, and reviewers use demo accounts.
- The left-sidebar Reminders item becomes a Dashboard that shows upcoming events and reminders.
- Never planned, now or in the future: to-do lists, chores, projects and task assignment; an admin role; medical advice, dosage recommendations, drug-interaction checks, and integration with healthcare systems or pharmacies; hidden, compulsory or background location tracking, and location history.
- The content of v1 is set in section 13 and can be revised after the v0 test.

**Resolved questions**

1. The name FamilyHub is kept for v0 and the repository is named `familyhub`. An iPhone app with the same name exists, so the name is reviewed again before v1.
2. In-app and Web Push only for due and missed reminders is accepted for v0 (DEC-10). Settings tells members that reminders can arrive late if push is off and the app is not opened.

There are no open questions for v0.
