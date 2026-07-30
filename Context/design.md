# Design — Listen Together

Companion to `spec.md` (requirements) and `architecture.md` (system design).
This is the visual/UX design foundation: component system, tokens, and key
screen patterns. `Apps/frontend` currently has bare Next.js 14 + Tailwind
with no theme, no component library, and no design tokens — this doc is the
starting point, not a record of something already built.

## 1. Design principles (derived from spec.md / architecture.md, not invented)

- **Chrome never covers the player.** spec.md's ToS-compliance requirement
  (YouTube IFrame controls, Spotify Web Playback SDK) means our UI must
  never overlay or obscure either platform's native player. Layout has to
  treat the player as a fixed, untouchable region — chat/queue/presence
  live *around* it, never on top of it.
- **Host-authoritative state should look authoritative.** architecture.md
  §4.2 makes the host the single writer for playback. The UI should make
  who's host and what's host-only-controlled visually obvious (e.g. only
  the host's client shows enabled play/pause/seek controls; participants
  see a synced, disabled-looking transport).
- **Presence and sync status are first-class, not decorative.** The product
  literally sells "are we in sync" — connection state, drift, and resync
  need visible, low-anxiety indicators (spec.md P1: drift-detection banner
  with one-tap resync), not just a spinner.
- **Chat is open, voice is gated — the UI must not blur that line.**
  spec.md is explicit that text chat has no permission gating while voice
  does (Phase 3, host-managed speaker list, resolved 2026-07-30). Any
  future voice UI needs a visibly different affordance from chat so users
  aren't confused about which channel they have access to.
- **Capability messaging is inline, not a wall.** Resolved open question
  (spec.md, 2026-07-30): free-tier Spotify users get a dismissible in-room
  banner, not a blocking pre-join gate. Design should default to
  "let people in, then explain limits" over modal interruptions.

## 2. Component system: adopt shadcn/ui

**Recommendation: shadcn/ui (Radix primitives + Tailwind), added directly to
`Apps/frontend`.**

Why this fits the existing stack better than the alternatives:

- `Apps/frontend` already has Tailwind configured — shadcn/ui is a Tailwind
  layer over Radix, not a separate styling system to reconcile.
- Components are copied into the repo (`components/ui/*`), not pulled in as
  an opaque npm dependency — matches this project's general preference for
  owning its stack (see architecture.md §0's "no lock-in" reasoning for the
  Bun/Node choice) and keeps bundle size to only what's used.
- Accessibility (keyboard nav, focus management, ARIA) is handled by Radix
  primitives underneath, which matters here specifically because of the
  real-time list UIs this app needs (presence list, queue, chat) — those
  are exactly the patterns (popovers, dialogs, live-updating lists) Radix
  has already solved for keyboard/screen-reader correctness.
- Radix's original team has moved on to a newer primitives library (Base
  UI) as of 2026, but shadcn/ui itself remains the actively maintained,
  production-default choice for Next.js + Tailwind projects this size —
  not worth chasing the newer primitive library for a project this stage.

**Rejected:** a heavier pre-styled kit (e.g. Chakra, MUI) — would fight
Tailwind rather than extend it, and bundles far more than a room/chat/queue
UI needs. Building fully custom components with bare Radix (no shadcn
layer) — more control, but re-derives styling conventions shadcn already
provides for no benefit at this project's size.

**Action implied for Linear:** add `shadcn/ui` init + base components
(button, dialog, avatar, badge, scroll-area, tooltip) as a task under the
new design milestone (see §6) before Phase 1 room/chat/queue UI issues
build real screens — those issues should build *on* this, not invent
one-off styling per component.

## 3. Design tokens

Dark-mode-first, matching the genre convention this product is competing
in (Spotify, Discord, Teleparty/Watch2Gether all default dark) and reducing
eye strain for the long-session use case (listening rooms run 10+ minutes
per spec.md's own engagement metric). Light mode is a P2, not required for
Phase 1.

- **Base surface:** near-black (`#0B0D10`–`#121417` range), not pure `#000`
  — pure black makes elevation harder to show via shadow/tint alone.
- **Elevation via tint, not shadow.** Following Discord/Spotify convention:
  each raised surface (chat panel, queue panel, modal) is a slightly
  lighter tint of the base, not a drop shadow, since dark UIs read shadows
  poorly.
- **One accent color, used sparingly.** Reserve it for: host indicator,
  active-speaker indicator (Phase 3), primary CTA (Join Room, Create Room).
  Don't tint chat bubbles or queue rows with it — those should stay neutral
  so the accent keeps meaning.
- **Status colors, not decorative colors:** green = in sync / connected,
  amber = drifting / reconnecting, red = disconnected / error. These three
  map directly to spec.md's resync/drift requirements — define them as
  named tokens (`--status-synced`, `--status-drift`, `--status-offline`),
  not ad hoc Tailwind classes, so every component that shows connection
  state (presence list, drift banner, player) uses the same vocabulary.
- **Platform badges:** Spotify and YouTube each keep their own recognizable
  brand color (Spotify green, YouTube red) *only* on the small room-list
  platform badge (spec.md P0 requirement) — this is the one place
  borrowing platform-brand color is useful (fast visual scanning of a room
  list), not a precedent for using it elsewhere in the UI.
- **Type scale:** system font stack (`ui-sans-serif` / Inter fallback) —
  no custom webfont needed for a utility-driven, chat-heavy UI where
  legibility at small sizes (chat, timestamps, presence names) matters more
  than brand typography.
- **Spacing/radius:** Tailwind defaults are sufficient; standardize on a
  single radius token (`rounded-lg` equivalent) across cards/panels/inputs
  so the UI doesn't accumulate inconsistent corner treatments room-by-room.

Concretely, these become CSS custom properties in `Apps/frontend/app/globals.css`
plus a corresponding `theme.extend.colors` block in `tailwind.config.ts` —
tokens defined once, referenced everywhere, not hardcoded hex per component.

## 4. Key screen patterns

### 4.1 Room list (`app/rooms/page.tsx`)
Reference points: Spotify's own room/session surfacing and generic
"browse joinable sessions" patterns (Watch2Gether/Teleparty room lists).
Each row needs, per spec.md P0 acceptance criteria: room name/host,
participant count, and a platform badge (Spotify/YouTube) — badge must be
visible *before* joining, not after. Private rooms (spec.md, resolved
2026-07-30: toggle at creation, default public) simply don't appear here.

### 4.2 Room view (`app/room/[id]/page.tsx`)
Three-region layout, player always fixed and never covered:
- **Player region** — YouTube IFrame (Phase 1) / Spotify state indicator
  (Phase 2), host-only transport controls, drift/resync banner anchored
  here (spec.md P1) since it's about *this* region's state.
- **Side panel, tabbed or split** — chat (open to all) and queue
  (add-anyone, auto-advance) as parallel, not stacked-forever, so a long
  chat doesn't push the queue out of reach in a long session.
- **Presence strip** — persistent, not buried in a menu, since "who's
  here" is core social value (spec.md user story). Host is visually
  marked (crown/badge icon), matching the host-authoritative model.

### 4.3 Voice/talk permission (Phase 3, forward-looking only)
architecture.md's `Participant.canTalk` stub and spec.md's resolved
decision (host-managed speaker list, Discord-stage style) point directly
at Discord's Stage Channel pattern: a distinct "Speakers" vs "Audience"
grouping in the presence list, a request-to-talk affordance for audience
members, and approve/deny controls that only render for the host. Referenced
here so Phase 1 presence-list UI doesn't paint itself into a layout that
can't grow this grouping later — leave room for a speakers/audience split
in the presence component's structure even though it's inert until Phase 3.

## 5. Accessibility baseline

Targeting WCAG 2.1 AA (see `design:accessibility-review` skill for a formal
audit once real screens exist) — called out explicitly because this app's
core interactions are exactly the categories that get missed by default:

- **Color contrast** — dark theme must hit 4.5:1 for body text, 3:1 for
  large text/icons, checked against the actual token values in §3, not
  assumed from "dark mode looks fine."
- **Live-updating regions need `aria-live`.** Chat messages, presence
  join/leave, and drift/resync banners are all DOM updates with no user
  action triggering them locally — screen readers need `aria-live="polite"`
  (chat, presence) or `"assertive"` (disconnect/error banners) or these
  updates are silently missed.
- **Keyboard-operable transport controls.** Host playback controls,
  queue add/remove, and (Phase 3) speak request/approve must all be
  reachable and operable via keyboard alone — this is where shadcn/Radix's
  built-in focus management (§2) directly pays off instead of being
  re-implemented per component.
- **Don't rely on color alone for status.** The sync-status colors in §3
  (green/amber/red) need an accompanying icon or text label — colorblind
  users are a real fraction of any real-time-sync product's audience, and
  drift status is exactly the kind of thing that shouldn't be
  color-only.

## 6. Linear milestone

A new cross-cutting milestone — **"Design System — Visual & UX
Foundation"** — has been created in the Listen Together project (not a
`Phase N` milestone, since this work underlies UI issues across Phase 1–3
rather than sitting in one phase). Scope: shadcn/ui setup, token
definitions from §3, and applying the room-list/room-view patterns from §4
to the existing Phase 1 frontend issues. See Linear for the issue
breakdown; this doc is the spec those issues should be scoped against.

## 7. Open design questions

- **Light mode** — deferred (P2). Revisit if user feedback or analytics
  show meaningful demand; not blocking Phase 1.
- **Brand identity (logo, product name treatment)** — out of scope for this
  pass, which is deliberately about the *system* (tokens, components,
  screen patterns), not a brand mark. Flag as a separate task if/when
  needed.
- **Mobile/responsive breakpoints for the three-region room layout (§4.2)**
  — not resolved here; the room view's three-region layout assumes desktop
  width. Needs a decision before Phase 1 room-view issues are considered
  complete, since spec.md doesn't scope mobile web explicitly one way or
  the other.

## References

- [Spotify Jam — collaborative session UI](https://newsroom.spotify.com/2023-09-26/spotify-jam-personalized-collaborative-listening-session-free-premium-users/) — presence, host device indicator, shared queue pattern.
- [Discord Stage Channels FAQ](https://support.discord.com/hc/en-us/articles/1500005513722-Stage-Channels-FAQ) — Speakers vs. Audience grouping, request-to-speak/approve flow (informs §4.3).
- [Discord: Best Practices for Running and Moderating Stage Channels](https://discord.com/blog/running-moderating-discord-stages-best-practices) — moderator control patterns.
- [shadcn/ui vs Radix UI — Vercel](https://vercel.com/i/shadcn-vs-radix) — component-system tradeoff basis for §2.
