# Product Timeline — 6 Months (Aug 2026 – Jan 2027)

Companion to `Context/spec.md` (phasing), `marketing-plan.md` (channels),
and `sales-playbook.md` (partnership execution). Month-by-month plan of
**what ships** and **what drives growth/popularity** that month, so
feature work and go-to-market move together instead of features shipping
into silence.

**Grounded in actual current state**, checked in Linear (project "Listen
Together," team 11TT) before writing this: as of 2026-07-30, all six
Phase 1 issues are active — 11T-77 (room creation) and 11T-78 (real-time
transport) are **In Review**; 11T-79 (YouTube sync), 11T-80 (public room
list), 11T-81 (open text chat), 11T-82 (shared queue) are **In Progress**.
None are Done yet, so Month 1 below assumes Phase 1 finishes, not restarts.

Per `CLAUDE.md`'s "Research requests" rule: research claims are linked
inline, and each month states what `spec.md`/existing milestones already
commit to before adding growth tactics on top.

## Month 1 — August 2026: Finish Phase 1, apply the design system

**What spec.md/Linear already establish:** Phase 1 scope is room creation,
real-time transport, public room list, open text chat, YouTube sync,
shared queue (issues 11T-77–82, all active now). The "Design System —
Visual & UX Foundation" milestone (`Context/design.md`) is meant to
underlie these screens, not follow them.

**Features this month:**
- Close out all six Phase 1 issues (11T-77 through 11T-82) to Done.
- Apply `Context/design.md`'s shadcn/ui setup and design tokens to the
  room list and room view as those screens land — not as a separate pass
  afterward.
- Add the growth-metric logging `marketing-plan.md` §6 flagged as missing:
  invite-link share rate and room-list-to-join conversion, alongside the
  drift/conversion metrics `architecture.md` §10 already specifies.

**Growth activity this month:** none public yet — this is a closed,
internal-only build month. Founder/team runs their own rooms as the first
real usage (dogfooding), which is also the cheapest way to catch drift/UX
issues before anyone else sees them.

## Month 2 — September 2026: Soft launch + Product Hunt prep begins

**What marketing-plan.md §4 already establishes:** the public room list
and invite-link joining are themselves growth mechanics; seeding a few
always-on public rooms avoids an empty room list on a new visitor's first
look.

**Features this month:**
- Ship P1 nice-to-haves that reduce launch risk: drift-detection banner
  (spec.md P1), since a public audience will hit network variance a closed
  alpha group didn't.
- Seed 3–5 always-on themed public rooms (per `marketing-plan.md` §4).

**Growth activity this month:**
- Soft-launch the room list publicly — no press push yet.
- Begin Product Hunt prep per `sales-playbook.md` §3: [Product Hunt launch
  prep starts ~4 weeks before launch day, building a waitlist and
  first-hour-supporter
  list](https://getlaunchlist.com/blog/how-to-launch-on-product-hunt-2026)
  — this month is that lead-up, targeting a Month 3 launch.
- Start the outreach in `sales-playbook.md` §2 and §5 (Discord communities,
  music blogs) now, so relationships exist before the Product Hunt push
  needs them for first-hour support.

## Month 3 — October 2026: Public Phase 1 launch

**What spec.md already establishes:** moderation (report action +
profanity filter) must ship before the room list is fully public, since
rooms are joinable by strangers (spec.md, resolved 2026-07-30) — this is
folded into 11T-81 and should already be done by Month 1.

**Features this month:** primarily stabilization/bug-fix based on
Month 2's soft-launch data — no major new features planned; this month is
about the launch event, not new scope.

**Growth activity this month (the main push):**
- **Product Hunt launch** — per `sales-playbook.md` §3 checklist: launch
  Tuesday/Wednesday at 12:01 AM PST for max traffic, or a weekend if the
  #1-of-day badge matters more; have 200+ first-hour supporters queued;
  don't ask directly for upvotes.
- Reddit/Discord community seeding push (`marketing-plan.md` §4).
- Content marketing push leaning on the "listening party" search term,
  which is [already an active trend Apple Music and TikTok are validating
  with their own co-listening
  feature](https://9to5mac.com/2026/02/16/apple-music-and-tiktok-team-up-on-new-listening-party-feature-more/)
  (`sales-playbook.md` §4).
- Stand up the official Listen Together Discord server (start of the
  ~2-month runway toward Discord Partner Program eligibility —
  `sales-playbook.md` §2).

## Month 4 — November 2026: Post-launch iteration + Spotify groundwork

**What spec.md already establishes:** Spotify sync is Phase 2, hard-gated
by [Extended Quota Mode's requirement of a registered business entity and
250,000 MAU](spec.md's Known Constraints) — until then, Spotify sync ships
only as an allowlisted Development Mode beta (≤25 Client IDs).

**Features this month:**
- Iterate based on real Month 3 launch metrics against spec.md's Success
  Metrics targets (room creation → synced playback 70%+, YouTube drift
  under 2.5s, 2+ participant sessions 10+ min: 40%+).
- **Begin Spotify business-entity registration** — this is a long
  lead-time legal/administrative item, not engineering work, so starting
  it now (rather than at the start of Phase 2 engineering) avoids it
  becoming the bottleneck later.
- Start Phase 2 engineering groundwork (Spotify OAuth flow) in parallel,
  scoped for the allowlisted-beta constraint from day one.

**Growth activity this month:** no new public push — this is a
consolidation month. Continue the Discord/blog relationships from
`sales-playbook.md` at a steady low-effort cadence rather than a campaign.

## Month 5 — December 2026: Seasonal content + Spotify allowlisted beta

**What spec.md already establishes:** Phase 2 launches as a small,
invite-only allowlisted beta — `marketing-plan.md` §5 is explicit that
this must **not** be marketed broadly, since most interested users would
hit a 403 under the 25-Client-ID cap.

**Features this month:**
- Ship the Spotify allowlisted beta (≤25 Client IDs) to a small, named
  group of the most engaged Phase 1 hosts — not a public rollout.
- Ship room persistence (spec.md P1) — timed deliberately for the holiday
  season, since recurring-session support fits "same friend group, regular
  holiday listening sessions" better than a fresh room every time.

**Growth activity this month:**
- Holiday-season content push using the same "listening party" framing
  from Month 3 (`sales-playbook.md` §4) — seasonal hangouts are a natural
  content moment, no new tactic needed, just timed content.
- Check Discord Partner Program eligibility against the [8-week/500-member/
  activity thresholds](https://techwiser.com/how-to-become-a-discord-partner/)
  — the server stood up in Month 3 should be close to eligible by now;
  apply if thresholds are met.

## Month 6 — January 2027: Evaluate, then scope Phase 3

**What spec.md already establishes:** Phase 3 (voice chat with host-gated
talk permission, moderation expansion, age-restriction/COPPA compliance)
is explicitly gated behind "further along" Phase 1/2 progress, and
age-restriction work is flagged as more urgent given the public room list
already shipped in Phase 1.

**Features this month:**
- No new user-facing features shipped this month — this is an evaluation
  and planning month.
- Evaluate the full 6-month run against spec.md's lagging indicators:
  7-day host return rate (target 25%+), zero ToS violations, qualitative
  "did it feel in sync" satisfaction (target 80%+).
- Based on that evaluation, scope Phase 3 issues in Linear (voice chat,
  moderation expansion, COPPA/age-restriction) — per `CLAUDE.md`'s
  playbook, this is a PM (Claude) task once Phase 1/2 data exists to
  scope against, not before.

**Growth activity this month:** none new — the evaluation itself
determines whether Month 7+ growth should push toward a wider public
launch (if Phase 3 compliance work lands) or stay in steady-state
community growth (if it doesn't).

## Summary table

| Month | Ship | Growth push |
|---|---|---|
| 1 (Aug 2026) | Finish Phase 1 (11T-77–82), apply design system | None — internal dogfooding |
| 2 (Sep 2026) | Drift-detection banner, seed public rooms | Soft launch, Product Hunt + outreach prep begins |
| 3 (Oct 2026) | Stabilization only | **Product Hunt launch**, community seeding, content push |
| 4 (Nov 2026) | Iterate on launch metrics, start Spotify business registration | Steady-state outreach only |
| 5 (Dec 2026) | Spotify allowlisted beta (≤25), room persistence | Seasonal content, Discord Partner Program application |
| 6 (Jan 2027) | None — evaluation month | None — decide Phase 3 scope from data |

## References

- [Product Hunt 2026 launch guide](https://getlaunchlist.com/blog/how-to-launch-on-product-hunt-2026)
- [Discord Partner Program requirements](https://techwiser.com/how-to-become-a-discord-partner/)
- [Apple Music x TikTok "Listening Party" feature](https://9to5mac.com/2026/02/16/apple-music-and-tiktok-team-up-on-new-listening-party-feature-more/)
