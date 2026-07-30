# AGENTS.md — instructions for Codex (implementer)

Codex, you are the **implementer** on this project. Claude is the **PM** — it
writes requirements, breaks work into issues, reviews your output, and updates
priorities. You do not need to re-derive product decisions; they're already
made in `Context/spec.md` and Linear. If something genuinely isn't decided,
stop and flag it rather than guessing (see "When to stop" below).

## Where things live

- `Context/spec.md` — the full product spec. Source of truth for goals,
  non-goals, and acceptance criteria. Read this before starting any task.
- `Context/architecture.md` — the system architecture: component
  responsibilities, data model, WebSocket protocol/sequence flows, the
  host-authoritative sync model, auth boundary, and deployment shape. Build
  against this structure, not one you infer from the code alone — if a task
  seems to require deviating from it, that's a PM decision (see "When to
  stop" below), not a call to make silently.
- `Context/design.md` — the UX, accessibility, visual-system, and product
  writing foundation. For any user-facing frontend flow, the main implementer
  writes a short implementation spec first, then sends it to the Designer
  sub-agent for review against this doc before app-code implementation starts.
- **Linear (project "Listen Together", team 11TT) is the sole source of
  truth for work items** — no local task mirror exists anymore. Each issue
  has: description, acceptance criteria, dependencies, and a status
  (`Todo` / `In Progress` / `In Review` / `Done`). Read the issue directly
  before starting work; don't rely on a cached/remembered version of it.
- `Context/sub-agent-workflow.md` — default coordination guide for Codex
  implementation work. The main Codex agent coordinates through Linear issue
  status/comments and `Context/`; app-code changes should be assigned to
  implementer sub-agents with bounded write scopes.
- `Apps/shared` — cross-app types and the WebSocket protocol
  (`WSClientEvent` / `WSServerEvent`). Extend this, don't duplicate types in
  `Apps/frontend` or `Apps/backend`.
- `Apps/frontend` — Next.js 14 (App Router, TypeScript, Tailwind).
- `Apps/backend` — Socket.IO on Bun holding room/presence/chat/queue state.
  Currently in-memory (`Apps/backend/src/rooms.ts`) — that's a known
  Phase 1 simplification, not a bug. See `Context/architecture.md` §0 for
  why Socket.IO/Bun over the original `ws`/Node scaffold.

## How to pick up work

0. Read `Context/sub-agent-workflow.md`. As the main Codex agent, coordinate
   through Linear issue status/comments and `Context/`; assign app-code
   changes to implementer sub-agents with separate write scopes. Testing
   sub-agents are read-only unless explicitly using the E2E plan writer role,
   which may write only `Context/e2e-test-plan.md`.
1. In Linear, find an issue in project "Listen Together" (team 11TT) with
   status `Todo` whose blocking issues are all `Done`.
2. Move it to `In Progress` before starting.
3. For user-facing work, write a short implementation spec that names the
   target user, user goal, UX states, copy/microcopy needs, accessibility
   notes, and affected screens. Send it to the Designer sub-agent to review
   against `Context/design.md`; resolve any blocking UX concerns before
   spawning frontend implementers.
4. Ensure implementer sub-agents build against the acceptance criteria in the
   issue description — not against their own interpretation of the spec. If
   the acceptance criteria seem wrong or incomplete given `Context/spec.md`,
   flag it (see below) instead of silently expanding scope.
5. Grep the codebase for `TODO(<issue-id>)` comments (e.g. `TODO(11T-79)`) —
   these mark exact spots earlier scaffolding left for that issue.
6. When done, move the issue to `In Review` and leave a short implementation
   note as a Linear comment on the issue (what you built, what you
   deliberately left out, any follow-up work you think is needed).

## Guardrails (from spec.md — do not violate)

- **Never cache or store audio/video bytes.** Only metadata (track/video ID,
  title, timestamps) persists. This is a legal constraint, not a preference.
- **Never overlay or obscure YouTube player controls.** ToS requirement.
- **Spotify Web Playback SDK is control-only** — never used to capture or
  redistribute content.
- **Room creation requires login; joining never does.** Don't add auth
  friction to the join flow.
- **No single-stream "radio" broadcast for Spotify** — each participant's own
  Spotify account plays independently, kept in sync via play/pause/seek
  calls. This is permanently out of scope for Spotify, not a v1 cut.
- Spotify sync is Phase 2 and ships allowlisted/Development-Mode only (see
  `Context/spec.md` Timeline Considerations — Extended Quota Mode needs
  250k MAU + a registered business, which we don't have yet). Don't build
  Spotify features assuming production-scale quota.
- **Every incoming WS event must pass `parseClientEvent` (`Apps/shared`)
  before your handler touches it.** TypeScript types don't validate at
  runtime — see `Context/architecture.md` §9. Don't add a new event path
  that skips this.
- **Never log a chat message body or any user-typed content verbatim.**
  Log metadata (roomId, participantId, length) only — see §10.
- **Never use `dangerouslySetInnerHTML` on chat/display-name content**
  without an explicit sanitization step (e.g. DOMPurify) alongside it — flag
  it for PM review if a task seems to need it (§9).
- **Room IDs are not client-chosen at creation time.** If you're
  implementing 11T-77 (room creation + anonymous join), generate the room ID
  server-side — don't let the create flow accept a client-supplied ID (§9).

## When to stop and ask the PM (Claude) instead of guessing

- Acceptance criteria in a Linear issue conflict with `Context/spec.md`.
- A task requires a product decision that's listed under spec.md's "Still
  Open" questions (e.g., voice permission-granting mechanism, private/unlisted
  room toggle, moderation approach).
- You need to add a new WebSocket event type not in
  `Apps/shared/src/index.ts` — propose it there first so both apps agree
  on the contract before either implements against it.
- Your implementation would deviate from `Context/architecture.md` (e.g.
  moving playback authority off the host, adding persistence beyond what
  §3 describes, merging the two deployables) — flag it rather than just
  building the deviation.

Leave the question as a Linear comment on the issue and move it to a
`Blocked` status (or add a `blocked` label if no such status exists) rather
than making the call yourself.

## Conventions

- TypeScript strict mode is on everywhere — don't loosen `tsconfig.json`.
- Keep the WebSocket protocol (`WSClientEvent`/`WSServerEvent` in
  `Apps/shared`) as the only contract between `Apps/frontend` and
  `Apps/backend` — no direct imports between the two apps.
- Favor small, focused PRs per Linear issue over one big change.
- Every acceptance-criteria checkbox you check off in `## Implementation
  notes` needs either a passing automated test or an explicit "manually
  verified against target" note (`Context/architecture.md` §11) — not
  neither. Real YouTube playback drift is manual-QA-only; don't imply it's
  covered by a unit test.
