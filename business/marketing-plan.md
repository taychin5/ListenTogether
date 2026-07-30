# Marketing Plan — Listen Together

Companion to `business-model-canvas.md` and `Context/spec.md`. Covers
positioning, competitive landscape, target segments, channels, and phased
go-to-market. Per `CLAUDE.md`'s "Research requests" rule, every external
claim is linked inline, and each section states what `spec.md` already
commits to before adding new findings.

## 1. Positioning

**What spec.md already says:** the problem statement is specific —
existing tools (Spotify Group Session/Jam, screen-sharing, "count of 3, hit
play") don't let people mix Spotify and YouTube listeners in one browser
room, and break down over network latency.

**Research adds — why the underlying need is bigger than "sync a song":**
[80% of Gen Z reported feeling lonely in the past year (2025 GWI survey),
and community/voice apps have shifted from optional to core social
infrastructure for that
group](https://blog.sugo.com/community-chat-app-why-social-audio-is-redefining-real-time-connection-june-2026/).
Positioning should sell the *hangout*, not the sync engine: "hang out with
your friends' music/video taste, from any browser, whether or not you're
on the same platform" — sync quality is the trust mechanic underneath that
promise, not the headline.

**Positioning statement (draft):** *Listen Together is the browser-based
room where your friends hang out around music and video in real time —
whether they're on Spotify Premium or just watching along on YouTube — no
app install, no account required to join.*

## 2. Competitive landscape

**What spec.md already says:** names Spotify Group Session/Jam as the
direct point of comparison and explicitly rules out building a
single-broadcast "radio" mode for Spotify (ToS-prohibited) and rules out
hosting/redistributing content ourselves.

**Research adds:**

| Product | Model | Gap this product fills |
|---|---|---|
| [Spotify Jam](https://newsroom.spotify.com/2023-09-26/spotify-jam-personalized-collaborative-listening-session-free-premium-users/) | Free Spotify feature, app-only, Spotify-account-only | Can't mix in a YouTube-only friend; not a standalone product |
| [Teleparty](https://watchtogether.watch/teleparty-alternative) | Freemium browser extension, $6.59/mo (or $3.99/mo annual) Premium for voice chat + extra services | Extension-based, video-only, no shared-queue music focus |
| Watch2Gether | Freemium, no-account instant rooms, account needed for persistence | Video-centric, not built around Spotify-account sync |
| Discord (voice/stage channels) | Freemium, [Nitro $2.99–$9.99/mo, mostly cosmetic perks](https://www.eesel.ai/blog/discord-pricing) | Requires persistent server membership; no built-in music-sync mechanic |
| [Turntable.fm (2011–2013, defunct)](https://www.forbes.com/sites/quora/2013/03/28/what-killed-turntable-fm/) | Directly streamed/licensed music through its own platform | Cautionary precedent: don't own content delivery — spec.md's non-goal already avoids this exact failure mode (see business-model-canvas.md §9) |

**Positioning implication:** the "mix Spotify + YouTube in one room,
browser-native, zero-install-to-join" combination isn't offered by any of
the above as a single product — that's the wedge.

## 3. Target segments

**What spec.md already says:** hosts (logged in, Spotify Premium or
YouTube), Spotify Premium participants, free-tier/no-account participants.
See `business-model-canvas.md` §1 for the full breakdown — not repeated
here.

**Marketing prioritization for Phase 1 (YouTube-only, per spec.md
phasing):** target the **free-tier/no-account participant** and **host**
segments first, since Phase 1 has no Spotify sync at all (spec.md Timeline
Considerations) — early messaging should not lead with "sync your Spotify"
until Phase 2 ships, or it sets an expectation the product can't yet meet.

## 4. Channels & growth loops

**What spec.md already says:** room creation requires login, but joining
never does (P0), and there's a public room list showing platform per room
(P0). Both are product mechanics that double as growth mechanics.

**Research adds:**
- **Invite-link virality is structural.** Zero-friction joining is exactly
  the mechanic that powered [Zoom's referral-driven pandemic
  growth](https://www.molfar.io/blog/viral-loops) — "share a link, no
  signup to join" removes the single biggest drop-off point in any
  invite loop. This should be the primary Phase 1 channel: make sharing a
  room link (not "sign up for the app") the core CTA everywhere in the UI.
- **Public room list doubles as organic discovery**, closer to
  [Clubhouse's early invite/browsable-room
  model](https://www.molfar.io/blog/viral-loops) than to referral
  marketing — worth seeding a handful of always-on public rooms (e.g.
  themed YouTube listening rooms) at launch so the room list isn't empty
  for a new visitor's first impression.
- **Launch/community channels:** Product Hunt and niche community launches
  are a standard low-cost early-adopter channel for
  [products like this](https://www.molfar.io/blog/viral-loops); target
  communities where "watch party" and "listen together" tools already get
  discussed (Discord servers for music/fandom communities, r/spotify,
  r/discordapp-adjacent subreddits).
- **Content marketing:** short-form content (the same channels Gen Z
  already spends [3.2 hours/day
  on](https://blog.sugo.com/community-chat-app-why-social-audio-is-redefining-real-time-connection-june-2026/))
  demoing the "hit play once, everyone's in sync" moment — this is a
  visual, demoable product, which is a content-marketing advantage over
  less visual SaaS products.

## 5. Phased go-to-market

**What spec.md already says (Timeline Considerations):**
- **Phase 1 (MVP):** YouTube-only sync, public room list, open chat.
- **Phase 2:** Spotify Premium sync, but *capped at ≤25 allowlisted Client
  IDs* under Spotify Development Mode until the business-entity + 250k MAU
  gate is met (spec.md's Known Constraint — see Extended Quota Mode
  research already captured in spec.md's Open Questions/Resolved section).
- **Phase 3:** voice chat, moderation, COPPA/age-restriction work.

**Marketing plan mapped to those phases:**
1. **Phase 1 launch:** public, broad-reach marketing is safe here — YouTube
   sync has no MAU/business-entity gate (spec.md). This is where
   invite-link virality, Product Hunt, and community seeding (§4) should
   concentrate.
2. **Phase 2 (Spotify beta):** **must not be marketed broadly.** Because
   Spotify sync is capped at ≤25 allowlisted Client IDs in Development Mode
   (spec.md Timeline Considerations), any public marketing push implying
   "Spotify sync available to everyone" would both mislead users (most
   would hit a 403) and risk the exact ToS violation spec.md's Goal #5
   explicitly protects against. Treat Phase 2 as a closed/invite-only beta
   announcement to a small list, not a public campaign, until the business
   registration + 250k MAU path is realistic.
3. **Phase 3 (voice, moderation, compliance):** this is the point where
   broader/public-facing marketing (paid channels, press) becomes lower-risk,
   since moderation (spec.md, resolved 2026-07-30: report action +
   profanity filter, already in Phase 1 per 11T-81) and age-restriction
   work are the gating factors spec.md itself flags before a fully public,
   discoverable launch.

## 6. Success metrics

**What spec.md already says (Success Metrics section) — reuse these,
don't invent parallel marketing KPIs:**
- Room creation → first synced playback conversion: 70%+ within 30 days.
- 7-day return rate for hosts: 25%+.
- % of sessions with 2+ participants connected 10+ minutes: 40%+.
- Qualitative "did it feel in sync?" satisfaction: 80%+ positive.

**Marketing-specific additions on top of these:** invite-link share rate
(shares per room created) and room-list-to-join conversion rate — both
measure the two growth loops in §4 directly and aren't currently tracked
anywhere in spec.md or architecture.md's Observability section
(architecture.md §10); flag as a follow-up if these should be added to
the backend's structured logging.

## References

- [Spotify Jam](https://newsroom.spotify.com/2023-09-26/spotify-jam-personalized-collaborative-listening-session-free-premium-users/)
- [Teleparty pricing/model](https://watchtogether.watch/teleparty-alternative)
- [Discord Nitro pricing/model](https://www.eesel.ai/blog/discord-pricing)
- [What killed Turntable.fm](https://www.forbes.com/sites/quora/2013/03/28/what-killed-turntable-fm/)
- [Viral/invite-link growth loops (Zoom, Clubhouse)](https://www.molfar.io/blog/viral-loops)
- [Gen Z loneliness & social audio as infrastructure](https://blog.sugo.com/community-chat-app-why-social-audio-is-redefining-real-time-connection-june-2026/)
