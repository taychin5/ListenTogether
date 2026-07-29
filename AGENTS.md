# AGENTS.md — instructions for Codex (implementer)

Codex, you are the **implementer** on this project. Claude is the **PM** — it
writes requirements, breaks them into tasks, reviews your output, and updates
priorities. You do not need to re-derive product decisions; they're already
made in `Context/spec.md` and `tasks/*.md`. If something genuinely isn't
decided, stop and flag it rather than guessing (see "When to stop" below).

## Where things live

- `Context/spec.md` — the full product spec. Source of truth for goals,
  non-goals, and acceptance criteria. Read this before starting any task.
- `Context/architecture.md` — the system architecture: component
  responsibilities, data model, WebSocket protocol/sequence flows, the
  host-authoritative sync model, auth boundary, and deployment shape. Build
  against this structure, not one you infer from the code alone — if a task
  seems to require deviating from it, that's a PM decision (see "When to
  stop" below), not a call to make silently.
- `tasks/*.md` — one file per unit of work, sized to be doable in one sitting.
  Each has: description, acceptance criteria, dependencies, and a `Status`
  field (`todo` / `in-progress` / `in-review` / `done`). These are mirrored
  from Linear (project "Listen Together", team 11TT) — the `Linear:` line in
  each file is the issue ID for reference. You still work from this file, not
  Linear directly; the PM keeps the two in sync.
- `Apps/shared` — cross-app types and the WebSocket protocol
  (`WSClientEvent` / `WSServerEvent`). Extend this, don't duplicate types in
  `Apps/frontend` or `Apps/backend`.
- `Apps/frontend` — Next.js 14 (App Router, TypeScript, Tailwind).
- `Apps/backend` — Socket.IO on Bun holding room/presence/chat/queue state.
  Currently in-memory (`Apps/backend/src/rooms.ts`) — that's a known
  Phase 1 simplification, not a bug. See `Context/architecture.md` §0 for
  why Socket.IO/Bun over the original `ws`/Node scaffold.

## How to pick up work

1. Open `tasks/` and find a file with `Status: todo` whose `Depends on` list
   is all `done`.
2. Update its `Status` to `in-progress` before starting.
3. Implement against the acceptance criteria in that file — not against your
   own interpretation of the spec. If the acceptance criteria seem wrong or
   incomplete given `Context/spec.md`, flag it (see below) instead of
   silently expanding scope.
4. Grep the codebase for `TODO(tasks/<filename>)` comments — these mark the
   exact spots earlier scaffolding left for this task.
5. When done, set `Status: in-review` and leave a short note in the task file
   under `## Implementation notes` (what you built, what you deliberately
   left out, any follow-up tasks you think are needed).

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
  implementing task 01, generate the room ID server-side — don't let the
  create flow accept a client-supplied ID (§9).

## When to stop and ask the PM (Claude) instead of guessing

- Acceptance criteria in a task file conflict with `Context/spec.md`.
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

Leave the question in the task file under `## Blocked — needs PM input`
rather than making the call yourself.

## Conventions

- TypeScript strict mode is on everywhere — don't loosen `tsconfig.json`.
- Keep the WebSocket protocol (`WSClientEvent`/`WSServerEvent` in
  `Apps/shared`) as the only contract between `Apps/frontend` and
  `Apps/backend` — no direct imports between the two apps.
- Favor small, focused PRs per task file over one big change.
- Every acceptance-criteria checkbox you check off in `## Implementation
  notes` needs either a passing automated test or an explicit "manually
  verified against target" note (`Context/architecture.md` §11) — not
  neither. Real YouTube playback drift is manual-QA-only; don't imply it's
  covered by a unit test.
