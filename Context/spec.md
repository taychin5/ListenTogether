# Spec: Listen Together — Synchronized Music Listening Website

## Problem Statement
Friends and remote communities want to listen to music at the same time and talk about it in real time, but existing streaming apps (Spotify, YouTube) don't offer a lightweight, cross-platform way to do this from a browser. Spotify's own Group Session/Jam is app-only and Premium-gated; there's no equivalent for people who want to mix Spotify and YouTube listeners in one room. The result is people falling back to screen-sharing or ad hoc "count of 3, hit play" coordination, which breaks down over any network latency.

## Goals
1. Let a host create a shared listening "room" and have all participants hear/watch the same content in sync (target: playback drift under ~1.5s across participants).
2. Support both Spotify and YouTube as source platforms within the same product, respecting each platform's API constraints.
3. Time to first synced session (from landing on the site to hearing synced audio) under 2 minutes for a new user.
4. Provide social presence like a Discord room: anyone in the room can text chat together, but "talking" (voice) requires the host to grant permission to that participant. (Permission-granting mechanics — how a host grants/revokes talk access — are deferred to a later design pass; this spec only fixes the concept: chat is open to all, voice is host-gated.)
5. Stay within Spotify and YouTube API terms so the product doesn't risk API revocation (measured by zero ToS-triggered suspensions).

## Non-Goals
- **Hosting or redistributing audio/video ourselves.** We never proxy, cache, or store copyrighted audio/video — everything streams from the source platform through the listener's own player/account. (Legal necessity, not just scope choice.)
- **Free-tier Spotify playback control.** Spotify's Web API only allows remote playback control for Premium accounts, so free-tier Spotify listeners can only follow along via a "what's playing" indicator, not full sync control, in v1.
- **Single-stream broadcast ("radio" mode).** Spotify's policy explicitly bans playing content from one source to many simultaneous listeners; we will not build this for Spotify. (Out of scope permanently for Spotify, not just v1.)
- **Recording or downloading sessions.** No local caching/export of what played — pure live sync only. Avoids copyright and ToS exposure.
- **Other platforms (Apple Music, SoundCloud, Tidal) in v1.** Two platforms (Spotify + YouTube) is enough surface area to prove the concept; more integrations are a v2 consideration.
- **Native mobile apps.** Web-only for v1; revisit if retention data supports it.

## User Stories
- As a **host**, I want to create a room and pick a starting track/video, so my friends can join and immediately know what we're listening to.
- As a **host**, I want to connect my Spotify Premium or YouTube (no auth needed) account, so the room can play from my library/queue.
- As a **participant with Spotify Premium**, I want to link my own Spotify account, so my playback is remotely controlled in sync with the host rather than me manually pressing play.
- As a **participant without Spotify Premium**, I want to see what's currently playing and follow along on YouTube instead, so I'm not excluded from the room.
- As a **participant**, I want to see who else is in the room and react (emoji/quick message) without needing a full chat, so the experience feels social but light.
- As a **host**, I want to add tracks to a shared queue that anyone can contribute to, so the session doesn't rely on one person picking everything.
- As a **participant**, I want to text chat freely with everyone in the room, so we can talk about what's playing without needing anyone's permission.
- As a **host**, I want to grant or revoke individual participants' ability to talk (voice), so the room behaves like a Discord stage — anyone can listen and text, but only permitted people can speak. (Exact permission-granting UX/flow is a follow-up design task, not fixed in this spec.)
- As a **participant**, I want it to be clear whether I currently have talk permission or am listening-only, so I know why my mic isn't working.
- As a **user**, I want to see a list of active/joinable rooms and which streaming platform each one uses (Spotify or YouTube), so I can find and join a room that matches what I can access.
- As any **user**, I want to know clearly which parts of the experience require a Spotify Premium login vs. work for everyone, so I'm not confused about why sync doesn't work.
- As a **user on a flaky connection**, I want the app to tell me I've drifted out of sync and offer a one-tap resync, rather than silently degrading.

## Requirements

### Must-Have (P0)
- **Room creation requires login; joining does not.** A host must be logged in to create a room. Participants can join via link/code with no account.
  - *Acceptance:* Given a logged-out user tries to create a room, when they attempt to start, then they are prompted to log in first. Given a host has created a room, when they share the room link, then a participant can join without creating an account.
- **Public room list.** Users can browse a list of currently active/joinable rooms, showing at minimum: room name/host, participant count, and which streaming platform (Spotify or YouTube) the room uses, so they can pick a room they can actually participate in.
  - *Acceptance:* Given at least one active room exists, when a user visits the room list, then they see the room's platform (Spotify/YouTube) before joining.
- **Real-time transport via WebSockets.** All room state (playback sync events, presence, chat, queue updates) is delivered over a persistent WebSocket connection per client, not polling.
- **Open text chat.** Every participant in a room can send/receive text chat with everyone else in the room — no permission gating on text.
  - *Acceptance:* Given any participant is in a room, when they send a chat message, then all other participants in the room receive it in real time.
- **Spotify sync for Premium users.** Each participant authenticates their own Spotify account (OAuth); app issues `play`/`pause`/`seek` Web API calls to keep each participant's device in sync with the host's position.
  - *Acceptance:* Given two Premium users are in a room, when the host presses play, then both accounts start playback within ~1.5s of each other.
- **YouTube sync via IFrame Player API.** All participants (no auth required) watch/listen to the same embedded YouTube player, synced via our backend broadcasting play/pause/seek events.
  - *Acceptance:* Given three users are in a YouTube room, when one user's connection lags and resyncs, then their player seeks to the host's current position within 2 seconds of reconnecting.
- **Shared queue.** Any participant can add a track/video to the queue; queue advances automatically at track end.
- **Presence list.** Room shows a live list of who's currently connected.
- **Clear platform-capability messaging.** UI explicitly tells free-tier Spotify users that remote control isn't available for their account (per Spotify policy) and offers the YouTube fallback.
- **No content caching/storage.** No audio/video bytes are ever stored server-side; only metadata (track ID, title, timestamps) is persisted.
- **ToS-compliant embedding.** YouTube player controls are never overlaid or obscured by our UI; Spotify Web Playback SDK/Connect is used only for control, never content capture.

### Nice-to-Have (P1)
- **Voice chat, gated by host permission.** Participants can talk (voice) only after the host grants them permission; listening-only participants can still hear voice chat and use text chat. The specific mechanism for granting/revoking permission (e.g., raise-hand queue, host-managed speaker list) is an open design question, not specified here.
- Chat reactions (emoji) within a room.
- Room persistence (saved rooms/recurring sessions with the same friend group).
- "Now playing" history for a room (what was played, not the audio itself).
- Drift-detection banner with one-tap resync when a participant's playback slips out of tolerance.
- Basic room moderation (host can skip/remove queued tracks, mute chat).

### Future Considerations (P2)
- Additional platform integrations (Apple Music, SoundCloud) — architecture should keep the sync engine platform-agnostic so a new adapter can be added without a rewrite.
- Mobile app wrappers.
- Paid tier for larger rooms or premium room features.

## Success Metrics

**Leading indicators**
- Room creation → first synced playback conversion rate: target 70%+ within 30 days of launch.
- Median cross-participant playback drift: under 1.5s for Spotify Premium rooms, under 2.5s for YouTube rooms.
- % of sessions with 2+ participants actively connected for 10+ minutes: target 40%+.

**Lagging indicators**
- 7-day return rate for hosts (do they start a second session): target 25%+.
- Zero API ToS violations/suspensions from Spotify or YouTube (measured via platform compliance emails/audits).
- Qualitative satisfaction (post-session micro-survey: "did it feel in sync?") — target 80%+ positive.

## Open Questions

### Resolved
- ~~Sync transport~~ → **Decided: WebSockets.** (see P0 requirements)
- ~~Gate room creation behind login?~~ → **Decided: yes, host login required to create; joining stays anonymous.**
- ~~Age restriction / COPPA handling~~ → **Decided: deferred to Phase 3** (see Timeline Considerations). Not blocking for MVP or Phase 2, but must land before any public/discoverable launch that could attract minors, since we now have a public room list.
- **[Legal — researched]** Spotify's extended-quota requirements, checked directly: as of the current developer policy, Extended Quota Mode (needed to serve real user volume) requires **(1)** a registered business entity, **(2)** an active launched service, **(3)** a minimum of **250,000 monthly active users**, and **(4)** applications submitted via a company email — individuals are no longer eligible to apply (this changed May 2025). Until approved, the app stays in **Development Mode**, which as of July 2026 allows up to 25 allowlisted Client IDs sharing one quota, with non-allowlisted users blocked (403 errors). **This is a real chicken-and-egg constraint**: we cannot legally scale Spotify sync past a small allowlisted test group until we already have 250k MAU, which realistically means Spotify sync must launch as an allowlisted beta (P0 in Phase 2) while YouTube (no such restriction) carries public growth in Phase 1. This should be treated as a hard architectural/business constraint, not a legal-review action item — recommend incorporating a company registration step early if Spotify sync is core to the pitch.

- ~~Private/unlisted room toggle~~ → **Decided (2026-07-30): toggle at room creation, default public.** Host picks public/private when creating a room (`Room.isPublic`, already in `Apps/shared`); private rooms are joinable only via link/code and excluded from the room list. Unblocks Linear issue 11T-80.
- ~~Basic moderation before public launch~~ → **Decided (2026-07-30): ship minimal moderation in Phase 1**, not deferred to Phase 3. Add a report button and a basic profanity filter to open text chat (Linear issue 11T-81) before the room list is fully public, given rooms are joinable by strangers.
- ~~Voice/talk permission mechanism~~ → **Decided (2026-07-30): host-managed speaker list.** Host explicitly grants/revokes talk access per participant (Discord-stage style). Non-blocking for Phase 1 — apply when Phase 3 voice chat is broken into tasks.
- ~~Spotify-Premium messaging for free-tier users~~ → **Decided (2026-07-30): inline banner in the room.** Free-tier users can still join a Spotify room; a dismissible in-room banner explains they'll see a "what's playing" indicator instead of full sync, rather than a pre-join badge. Applies when Phase 2 Spotify UI is built.

### Still Open
_(none currently — see Resolved above for the latest decisions)_

## Timeline Considerations
- **Dependency:** Spotify Extended Quota Mode now requires a registered business entity and 250,000 MAU — this is not obtainable pre-launch. Spotify sync must ship as a Development Mode / allowlisted beta (≤25 users at a time) until that threshold is realistic, or the company must register as a business and re-plan around this gate.
- **Dependency:** YouTube API quota (default daily quota is limited) may need a quota increase request if usage scales — apply once usage projections exist. No business/MAU gate like Spotify's.
- **Suggested phasing:**
  - *Phase 1 (MVP):* YouTube-only sync, room creation (login-gated), public room list showing platform, open text chat, presence, shared queue. WebSocket transport built here, designed to carry both platforms.
  - *Phase 2:* Add Spotify Premium sync as an allowlisted beta (Development Mode limits apply — see dependency above) on top of the same room/queue infrastructure.
  - *Phase 3:* Voice chat with host-gated talk permission (once permission-mechanism design is resolved), age restriction / COPPA compliance work (now more relevant given the public room list from Phase 1), and other P1 features (drift detection, persistence, moderation).
