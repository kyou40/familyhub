# Family space: design (7 Dec 2026)

## Intent

The user asked: "Add a family space at the top right corner which member can join, and speak,
whoever also can join the space. In the space, member can voice call, and open camera. and it can
execute at the background."

This is a drop-in room, like a family voice channel. Nobody "calls" anybody: a member joins and
whoever else is there can hear them, and anyone in the family can join or leave at any time.

## Goals

- A button at the top right of the header, next to the bell and the avatar. It shows how many
  people are in the space, with their avatars, even before you join.
- Join: voice is on by default. Each member can mute, turn the camera on or off, and leave.
- The room shows who is in it, who is muted, and who is speaking (a ring round the tile).
- The call keeps running while the member moves between pages, and while the tab is in the
  background as far as the browser allows. A small "In family space" pill stays on screen to
  open the room again or to leave.
- Only members of the same family can see or join the space.

## Non-goals

- No ringing or notifications when someone joins (it is a drop-in room, not a call).
- No recording, screen sharing, chat in the room or more than one room per family.
- No TURN relay server (see Limits).

## Anti-goals

- The call must not drop on a page change.
- The first screen must not grow much: the WebRTC code and the room panel load only on Join.
- Mic or camera errors must never show a raw browser error.

## Approaches considered

1. **WebRTC mesh with signalling on Supabase Realtime (chosen).** Every member connects directly to
   every other. Offers, answers and network candidates go over a private Realtime channel; who is in
   the room is Realtime presence. Nothing new to host or pay for. Fine for up to about 6 people at
   once, which suits a family.
2. **A hosted media server (LiveKit, Daily, Twilio).** Scales and relays through firewalls, but needs
   an account, keys, a token-minting Edge Function and money. Too much for v0 with one day left.
3. **Signalling through database rows.** Slower and noisier than broadcast, and leaves rows behind.

## Design (the how, as decided)

- **Channel:** a new private Realtime topic `space:<family id>`, kept apart from `family:<id>` so
  members cannot send fake change signals there. A migration adds access rules on
  `realtime.messages`: a member may receive and send broadcast and presence messages on their own
  family's space topic only (`(select my_family_id())`, DEC-34 style).
- **Presence:** every signed-in member's app watches the space channel, so the header shows who is
  in. Joining "tracks" presence with `{ sid, userId, name, color, muted, camera }`, where `sid` is a
  random id per join (the same member on two devices is two people in the room).
- **Peers:** for each pair, the one with the smaller `sid` sends the offer. The offerer adds one audio
  and one video transceiver; the answerer fills the ones the offer created. The camera turns on and
  off with `replaceTrack`, so the connection never has to be renegotiated. Network candidates are
  queued until the other side's description is set. A peer that leaves presence, or whose connection
  fails, is closed.
- **Speaking:** a Web Audio analyser per stream (mine and each remote) is sampled about 5 times a
  second; above a threshold the tile gets a speaking ring.
- **Where it lives:** a `SpaceProvider` inside `AppShell` (the shell is a layout route and survives
  page changes). Remote audio plays through hidden `<audio>` elements owned by the provider, so it
  keeps playing when the room panel is closed. The call engine (`mesh.ts`) and the room panel are
  lazy chunks loaded on Join.
- **UI:** header button (icon plus count and up to 3 avatars) opens the room panel. Before joining,
  the panel lists who is there and has a Join button. In the room: video tiles or avatars, a
  speaking ring, a muted icon, and Mute, Camera and Leave buttons. The pill shows at the bottom
  (above the phone tab bar) whenever you are in the space and the panel is closed.
- **Errors:** permission denied, no device, device busy and unsupported browser each get a plain
  message. If the camera fails, voice continues.
- **STUN:** Google's public STUN server. CSP is unaffected (ICE and `srcObject` streams are not
  governed by `connect-src` or `media-src`).

## Limits (to say in the UI and docs)

- iPhone and iPad (Safari and the home-screen app) pause the camera, and may pause the microphone,
  while FamilyHub is in the background. Android Chrome and desktop browsers keep the call going.
- Without a TURN relay, two members behind strict firewalls (some offices, some mobile networks)
  may not connect. The room shows "Couldn't connect to <name>". Update (7 Dec, after the first live
  report): the `space-ice` Edge Function now hands members TURN relay credentials once a relay is
  configured (Cloudflare TURN or any TURN server, as Edge Function secrets).
- Mesh means each member sends their video to everyone; past about 6 people with cameras on,
  quality drops.
- The presence data comes from each member's own app, so a member could in principle pose as
  another member of the same family in the room. Acceptable inside one family.

## Left to the builder

Exact copy, icons, layout of tiles, speaking threshold, test seams.
