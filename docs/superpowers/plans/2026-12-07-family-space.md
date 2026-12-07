# Family space Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (native, chosen by the user). Steps use checkbox (`- [ ]`) syntax.

**Goal:** A drop-in family voice/video room opened from the header, which survives page changes.

**Architecture:** WebRTC mesh; signalling and presence on a private Realtime topic `space:<family id>`;
a `SpaceProvider` in `AppShell` owns the channel and (once joined) a lazily loaded `MeshCall` engine.

**Tech Stack:** React 18, supabase-js Realtime (broadcast + presence), WebRTC, Web Audio, Vitest, Playwright, pgTAP.

**Spec:** `docs/superpowers/specs/2026-12-07-family-space-design.md`

## Global Constraints

- Commits only before 16:00 UTC 7 Dec 2026 (`date -u` before each commit/push).
- First screen stays under 250 KB (`node scripts/initial-size.mjs`): engine and room panel are lazy.
- Policies use `(select public.my_family_id())` (DEC-34 test).
- Copy in `src/i18n/en.json` under a new `space` key only (another session edits other keys).
- Stage only own files; never `git add -A` or `git stash`.

## Review Focus

- Second device of the same member joins: treated as a separate participant (`sid` per join).
- Mic permission denied: friendly message, not joined, no presence tracked.
- Camera fails while in the room: voice continues, friendly message.
- Other member closes the tab: their tile disappears (presence leave closes the peer).
- Network candidate arrives before the offer is applied: queued, not lost.

---

### Task 1: Realtime access rules for the space topic

**Files:** Create `supabase/migrations/20261208001500_family_space.sql`; Test `supabase/tests/database/33_family_space.test.sql`

- [ ] Test: as a member, `realtime.topic()` set to `space:<own family>` passes the select and insert policies for
  extensions `broadcast` and `presence`; `space:<other family>` fails; `family:<own>` insert fails.
- [ ] Policies `fh_space_receive` (select) and `fh_space_send` (insert) on `realtime.messages`.
- [ ] `supabase db reset` is not needed: `supabase migration up --local`, then `supabase test db`.

### Task 2: Mesh engine (`src/features/space/mesh.ts`)

**Interfaces — Produces:**
- `type SpaceMember = { sid: string; userId: string; name: string; color: string; muted: boolean; camera: boolean }`
- `type Signal = { from: string; to: string; kind: 'offer' | 'answer' | 'ice'; sdp?: string; candidate?: RTCIceCandidateInit }`
- `class MeshCall { constructor(opts: { sid: string; local: MediaStream; send: (s: Signal) => void; makePeer?: () => RTCPeerConnection; onChange: () => void }); sync(members: SpaceMember[]): void; receive(s: Signal): Promise<void>; setCamera(track: MediaStreamTrack | null): Promise<void>; remoteStream(sid): MediaStream | undefined; peerState(sid): RTCPeerConnectionState | undefined; close(): void }`
- `shouldOffer(mine: string, theirs: string): boolean` (smaller sid offers)

Tests (`tests/unit/space/mesh.test.ts`, fake RTCPeerConnection): smaller sid creates an offer and sends it to
the other; larger sid waits; receiving an offer sends an answer; ICE before remote description is queued and
added after; a member leaving `sync` closes its peer; `setCamera` calls `replaceTrack` on every video sender;
signals for another `to` are ignored.

### Task 3: Media helpers (`src/features/space/media.ts`)

- `mediaErrorKey(err: unknown): 'denied' | 'notFound' | 'busy' | 'unsupported' | 'failed'` (by `DOMException.name`).
- `openMic(): Promise<MediaStream>`, `openCamera(): Promise<MediaStreamTrack>`, `speakingLevel` meter
  `watchSpeaking(stream, onChange: (speaking: boolean) => void): () => void`.
- Tests: error name mapping (NotAllowedError, SecurityError → denied; NotFoundError, OverconstrainedError → notFound;
  NotReadableError, AbortError → busy; missing `navigator.mediaDevices` → unsupported).

### Task 4: Channel + provider (`spaceChannel.ts`, `SpaceProvider.tsx`)

- `presenceMembers(state: Record<string, SpaceMember[]>): SpaceMember[]` — flatten, sort by name; tested.
- Provider context: `{ members, joined, joining, error, muted, camera, speaking: Set<string>, panelOpen, setPanelOpen, join, leave, toggleMute, toggleCamera, remote(sid) }`.
- Joining: open mic (error → message, abort), lazy `import('./mesh')`, `track()` presence, create MeshCall.
- Hidden `<audio autoplay>` per remote member, owned by the provider.

### Task 5: UI (`SpaceButton.tsx`, `SpacePanel.tsx` lazy, `SpacePill.tsx`)

- Button in `TopBarActions` before the bell: label "Family space, N in" / "Family space, empty".
- Panel (Sheet): members list with tiles (video if camera on, else avatar), speaking ring, muted icon;
  Join / Mute / Camera / Leave; limits note.
- Pill fixed above the phone tab bar when joined and panel closed: "In family space · N", Open, Leave.
- Unit test: button shows count from members; pill appears only when joined.

### Task 6: Playwright (`tests/e2e/space.spec.ts`)

- Launch with `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream`; two members; Mum joins,
  Dad sees "1 in", joins; both see each other; Dad's remote audio element has a live track; Mum turns camera on
  → Dad's tile shows a playing video; Dad goes to Calendar → still in (pill); Mum mutes → Dad sees muted; Dad leaves.

### Task 7: Docs, suites, go-live

- DEC-45 row in `docs/spec/spec-part-1-a-f.md`; all suites; commit; push; `supabase db push --linked`; verify live.
