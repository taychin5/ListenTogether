# Business Model Canvas — Listen Together

Companion to `Context/spec.md` (requirements) and `Context/architecture.md`
(system design). This applies the standard 9-block Osterwalder canvas to
the product as `spec.md` currently defines it, plus research on comparable
products' business models. Every external claim below is linked inline per
`CLAUDE.md`'s "Research requests" rule; each block also states what
`spec.md` already commits to on that topic before adding anything new.

## 1. Customer Segments

**What spec.md already says:** the User Stories section names three
segments directly — the **host** (creates rooms, connects Spotify Premium
or YouTube), the **Spotify Premium participant** (own account, remote
sync), and the **free-tier/no-account participant** (YouTube, or
"what's playing" fallback on Spotify). spec.md's problem statement frames
all of them as "friends and remote communities."

**Research adds:** the underlying need these segments share is stronger
than "wants to hear the same song" — [Gen Z reports 80% felt lonely in the
past year (2025 GWI survey via SUGO)](https://blog.sugo.com/community-chat-app-why-social-audio-is-redefining-real-time-connection-june-2026/),
and the same source notes community/voice apps have become "core social
infrastructure" rather than optional add-ons for that demographic — i.e.
the segment isn't just "people who want synced audio," it's remote friend
groups substituting real-time co-presence for in-person hangouts.

- Hosts: socially central friend-group members, comfortable creating and
  sharing a room link.
- Spotify Premium participants: already-paying Spotify users who want
  their existing library/account in sync with friends.
- Free-tier / anonymous participants: the largest-volume, lowest-friction
  segment — no login required to join (spec.md P0), which matters because
  friction at the join step is exactly where invite-based growth (§ below,
  Marketing Plan) dies if it isn't near-zero.

## 2. Value Propositions

**What spec.md already says:** target playback drift under ~1.5s, time to
first synced session under 2 minutes, cross-platform (Spotify **and**
YouTube in one room), Discord-style open chat with host-gated voice, and a
public room list so users can find a joinable room.

**Research adds — how this differs from existing options:**
- Spotify's own [Jam feature](https://newsroom.spotify.com/2023-09-26/spotify-jam-personalized-collaborative-listening-session-free-premium-users/)
  is Spotify-only and app-gated; it can't mix a YouTube-only friend into the
  same room the way this product's dual-platform room model does — that's
  the specific gap spec.md's problem statement calls out ("no equivalent for
  people who want to mix Spotify and YouTube listeners in one room").
- Compared to [Teleparty](https://watchtogether.watch/teleparty-alternative)
  and Watch2Gether, which are video-co-watch tools bolted onto streaming
  services via browser extension, this product is browser-native (no
  extension install) and centers social presence (chat + voice permission
  model) as a first-class feature, not an add-on.
- Compared to Discord voice channels/stages, which require both people to
  already be in the same Discord server, room links here are shareable and
  joinable with zero account setup — closer to the [Zoom-style invite-link
  growth mechanic](https://www.molfar.io/blog/viral-loops) than to a
  persistent-membership community platform.

## 3. Channels

**What spec.md already says:** nothing directly — go-to-market isn't in
scope of the product spec. This block is net-new, informed by the product
mechanics spec.md *does* define (public room list, shareable room link, no
login to join).

**Research adds:**
- **Invite-link virality is structural, not a marketing add-on.** Because
  joining a room requires no account (spec.md P0), every shared room link
  is a frictionless acquisition channel — the same mechanic that drove
  [Zoom's pandemic-era growth](https://www.molfar.io/blog/viral-loops).
- **The public room list is itself a discovery channel** (spec.md P0
  requirement) — distinct from invite links, this lets a user find and
  join a room from *strangers*, which is closer to Clubhouse's early
  browsable-rooms model than to a pure referral loop.
- **Community/launch channels:** [Product Hunt and niche community
  launches](https://www.molfar.io/blog/viral-loops) are a standard,
  low-cost channel for early-adopter traction on a product like this.
- See `marketing-plan.md` for the full channel strategy and phasing.

## 4. Customer Relationships

**What spec.md already says:** joining is anonymous/self-serve; room
creation requires login but no onboarding flow is specified. No support/CS
model is defined — consistent with a lean MVP.

**Applied here:** relationship is self-serve and product-led for v1 — no
sales motion, no dedicated support. The "relationship" that matters most is
implicit: trust that sync actually works (spec.md's own qualitative success
metric — "did it feel in sync?" target 80%+ positive) and that platform
capability limits are communicated honestly (spec.md's resolved decision:
inline dismissible banner for free-tier Spotify users, not a bait-and-switch).

## 5. Revenue Streams

**What spec.md already says explicitly:** **no paid tier in v1** — this is
a stated non-goal ("Free-tier Spotify playback control" limits are a
platform constraint, not a paywall we impose). spec.md's Future
Considerations (P2) lists "Paid tier for larger rooms or premium room
features" as the only monetization idea currently on record, undecided and
unscoped.

**Research adds — pricing anchors from comparable freemium products**, for
if/when that P2 item gets scoped:
- [Teleparty Premium: $6.59/month, or $3.99/month billed annually (July
  2026), unlocking mobile apps, voice chat, and extra
  services](https://watchtogether.watch/teleparty-alternative) — a directly
  comparable "sync/watch-together" product's premium price point.
- [Discord Nitro Basic: $2.99–$3.99/month; full Nitro: $9.99/month — priced
  deliberately low as an "impulse purchase" to maximize freemium-to-paid
  conversion, with perks that are mostly cosmetic (animated avatars, emoji,
  higher video quality) rather than gated core
  functionality](https://www.eesel.ai/blog/discord-pricing) — a pattern
  worth following if this product monetizes: charge for room
  capacity/cosmetics, not for core sync (core sync being paywalled would
  contradict spec.md's inclusive "free-tier fallback" requirement).
- **Not recommended, and inconsistent with spec.md's non-goals:** any
  revenue stream that requires hosting/caching audio or video, or
  broadcasting one stream to many listeners — spec.md already rules both
  out for legal/ToS reasons (see Cost Structure below for why this also
  matters commercially).

## 6. Key Resources

**What spec.md/architecture.md already say:** the WebSocket sync engine
(Socket.IO on Bun, architecture.md §0), the `Apps/shared` protocol types,
and the Context docs (`spec.md`, `architecture.md`, `design.md`) that keep
Codex's implementation aligned. Spotify/YouTube API credentials are a named
resource (architecture.md §6, §9).

**Applied here:** the actual moat isn't the sync algorithm itself (drift
correction is a solved problem architecturally, per architecture.md §5) —
it's **platform API access and standing** (Spotify Extended Quota
approval, YouTube quota headroom) and the **Context/ docs as a resource**
that lets this two-agent (Claude PM + Codex implementer) workflow stay
coherent as the product grows, per `CLAUDE.md`.

## 7. Key Activities

**What spec.md already says:** building/maintaining the sync engine to the
stated drift targets, keeping Spotify/YouTube integrations ToS-compliant
(explicit P0 requirement), and — per the Timeline Considerations section —
**registering as a business entity and applying for Spotify Extended Quota
Mode**, since that's a hard prerequisite for Spotify sync to scale past 25
allowlisted users.

**Applied here:** that Spotify business-registration step isn't just
engineering process — it's a literal key activity on this canvas, since
without it Phase 2 revenue/growth on the Spotify side is capped by policy,
not by product quality.

## 8. Key Partners

**What spec.md/architecture.md already say:** Spotify (Web API / Web
Playback SDK) and YouTube (Data API / IFrame Player) are named platform
dependencies; architecture.md §7 names Fly.io/Railway as candidate hosting
partners for the persistent-WebSocket backend.

**Applied here as a canvas block:** both Spotify and YouTube are
simultaneously *distribution partners* (their content is the draw) and
*policy gatekeepers* (their ToS defines what's legally buildable — see
spec.md's Known Constraints). That dual role is why spec.md treats ToS
compliance as a P0 requirement rather than a legal-review afterthought.

## 9. Cost Structure

**What spec.md already says:** the "no hosting or redistributing audio/video
ourselves" non-goal is framed as a **legal necessity**, not just a scope
choice — audio/video always streams from the source platform through the
listener's own account/player.

**Research adds — why this is also a commercial decision, not only a legal
one:** [Turntable.fm, a near-identical "listen together" product from
2011–2013, shut down in large part because co-founder Billy Chasen said the
company "spent more than a quarter of our cash on lawyers, royalties and
services related to supporting
music"](https://www.forbes.com/sites/quora/2013/03/28/what-killed-turntable-fm/) —
it took on direct music-licensing costs by letting users stream tracks
*through* its own platform. spec.md's non-goal structurally avoids that
exact cost center by design: this product never touches licensing or
royalty costs because content always streams from the user's own
Spotify/YouTube session, not through our infrastructure. Cost structure is
therefore dominated by: engineering/hosting (persistent WS process,
architecture.md §7), not content licensing — a meaningfully different (and
cheaper) cost profile than Turntable.fm's.

## References

- [Spotify Jam](https://newsroom.spotify.com/2023-09-26/spotify-jam-personalized-collaborative-listening-session-free-premium-users/)
- [Teleparty pricing/alternatives](https://watchtogether.watch/teleparty-alternative)
- [Discord pricing/Nitro model](https://www.eesel.ai/blog/discord-pricing)
- [Viral/invite-link growth loops](https://www.molfar.io/blog/viral-loops)
- [Gen Z loneliness & social audio as infrastructure](https://blog.sugo.com/community-chat-app-why-social-audio-is-redefining-real-time-connection-june-2026/)
- [What killed Turntable.fm — Forbes/Quora](https://www.forbes.com/sites/quora/2013/03/28/what-killed-turntable-fm/)
