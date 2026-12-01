# Tester feedback (plan Task 28, spec M.3)

Issues found while testing the live site (https://kyou40.github.io/familyhub/), with
severity, what caused them and what was done. Blocker and high issues are fixed with a
test that failed first; medium issues get a decision.

Severity: **blocker** stops a core journey, **high** breaks a feature, **medium** is
wrong or confusing but has a way round it, **low** is cosmetic.

## 1 December 2026 (owner, live site)

| # | Issue | Severity | Cause | Outcome |
| --- | --- | --- | --- | --- |
| 1 | Sign-up refused a correct registration code | Blocker | The code was compared letter for letter; phone keyboards and copy and paste change case or add invisible characters | Fixed in `33cd573`: case, spaces and invisible characters are ignored (unit test) |
| 2 | Quick-add said "Join or create a family first" for a member | Blocker | New hosted Supabase projects do not grant the server role access to tables | Fixed in `8bf6462`: explicit grants, pinned by `90_grants` |
| 3 | No AI card appeared in the chat | High | Same as 2, and the database gave the chat check 5 s while it waits 5 s | Fixed in `8bf6462`: grants and a 30 s timeout (pgTAP) |
| 4 | No Add reminder button on cards | High | Followed from 3 (no cards) | Fixed with 3 |
| 5 | After leaving a family there was no way to create or join one without logging out | High | The page stayed on Settings | Fixed in `8bf6462` (goes to Welcome) and `510575c` (Settings offers Create or join a family); the owner's first retest ran a cached page |
| 6 | Reminder cards for "Help to buy milk later" stopped appearing | High | The AI kept suggesting items from older messages, which were then filtered as repeats; a card without a date blocked repeats forever | Fixed in `bb0fde1`: suggestions only from new messages, grounding, day-scoped repeats; open duplicates move under the new message |

## Found by the end-to-end tests

| # | Issue | Severity | Outcome |
| --- | --- | --- | --- |
| 7 | With Extra large text on a 320 px phone, every page scrolled sideways (up to 194 px) | High | Fixed in `3ef355b`; TS-20 now passes |

## Medium issues and decisions

| # | Issue | Decision |
| --- | --- | --- |
| M1 | A misspelt "tonigh" is not read as "tonight", so a chat card can get the wrong day | Kept: the card states the date in words before anything is saved, and the member can edit it |
| M2 | "Next Saturday" can mean either of two Saturdays | Kept: the preview shows the date in words (DEC in the AI evaluation notes) |

## Still to do

- A second tester (not the owner) for the real-phone checks: push within 60 s on Android and on an iPhone added to the Home Screen, and location sharing with a real position.
