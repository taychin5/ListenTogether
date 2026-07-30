# Sub-Agent Workflow — Listen Together

This is the default implementation workflow for this project. It keeps Claude
as PM, Codex as the main orchestrator, and sub-agents as focused helpers.
Always start from this workflow when building the app.

The main Codex agent coordinates work through Linear issues and `Context/`
docs. It may read the whole repo and run verification commands, but it should
not directly edit application code during normal feature work. App-code changes
belong to implementer sub-agents with bounded write scopes.

## Roles

| Role | Owner | Responsibility | Writes code? |
|---|---|---|---|
| PM | Claude | Owns `Context/spec.md`, `Context/architecture.md`, Linear, and product decisions | No |
| Main implementer / orchestrator | Codex | Chooses ready Linear issues, writes the pre-implementation spec for each user-facing task, coordinates sub-agents, updates workflow/context docs, verifies the repo | Linear issue comments/status and `Context/` |
| Designer sub-agent | Codex sub-agent | Reviews the implementer lead's pre-implementation spec against `Context/design.md`, user goals, UX states, accessibility, and product writing; writes design notes for implementers | No app code; design notes only |
| Backend implementer sub-agent | Codex sub-agent | Completes backend/server/shared-protocol work for one bounded task and reports changed files | Yes, bounded to backend/shared scope |
| Frontend implementer sub-agent | Codex sub-agent | Completes frontend/UI/client work for one bounded task and reports changed files | Yes, bounded to frontend scope |
| Sub-agent implementer | Codex sub-agent | Completes one bounded task in an isolated workspace and reports changed files when a backend/frontend split is not useful | Yes |
| Sub-agent reviewer | Codex sub-agent | Reviews a completed diff against one task's acceptance criteria | No, unless explicitly asked |
| Testing sub-agent | Codex sub-agent | Runs or designs verification for a completed diff and reports gaps | No |
| E2E plan writer | Codex sub-agent | Writes an end-to-end test plan once the app is large enough | Only `Context/e2e-test-plan.md` |
| Document writer | Codex sub-agent | Writes release/change notes and user-facing usage docs | Docs only |

## When to use sub-agents

Always consider sub-agents before implementation. Use them for:

- Independent Linear issues whose dependencies are `Done`.
- A single ready issue that has a clean backend/frontend split. In that case,
  spawn exactly two implementer sub-agents in parallel: one backend
  implementer and one frontend implementer.
- A reviewer pass while the main implementer continues non-overlapping work.
- A testing pass after implementation, especially when the main agent can keep
  integrating non-overlapping work.
- A document pass after implementation to capture what changed and how to use
  the program.
- A designer pass before user-facing frontend work, especially when the task
  changes a screen, flow, empty state, error state, onboarding/login/join
  experience, room list, room view, chat, queue, presence, or any user-facing
  copy.
- Small investigations with clear outputs, such as "find all protocol files
  touched by 11T-79 (YouTube sync)."

Do not use sub-agents for:

- Issues blocked by `Context/spec.md` "Still Open" decisions.
- Work that requires changing the same files as another active agent.
- Work that needs a new WebSocket event type before the contract is proposed in
  `Apps/shared/src/index.ts`.
- Spotify Phase 2 or voice/moderation Phase 3 work before those issues exist.
- A testing sub-agent that would need to edit application code, Linear issues,
  or `Context/` files. Testing is read-only unless explicitly using the E2E
  plan writer role.
- A designer sub-agent to make product-scope decisions that belong to Claude
  PM or to override `Context/design.md` without PM review.

If no clean sub-agent split exists, still use this workflow: keep the main
Codex agent as orchestrator, assign the app-code task to one implementer
sub-agent, and optionally spawn a review-only sub-agent after the diff exists.

## Default flow

1. Read `Context/spec.md`, `Context/architecture.md`, `AGENTS.md`, and
   the relevant Linear issue. For user-facing work, also read
   `Context/design.md`.
2. Pick all ready Linear issues: status `Todo` and every dependency is `Done`.
3. For every user-facing issue, the main implementer writes a short
   pre-implementation spec before spawning app-code implementers. The spec
   must include: target user, user goal, acceptance criteria summary, affected
   screens/components, main flow, empty/loading/error/offline states,
   user-facing copy or microcopy needs, accessibility notes, and any known
   constraints from `Context/design.md`.
4. Send that pre-implementation spec to the Designer sub-agent. The Designer
   reviews it against `Context/design.md`, user-centric design thinking, UX
   clarity, accessibility, and writing. It returns design notes, required
   copy, state guidance, and any blocking UX questions. If the issue has no
   user-facing surface, record "Designer pass not needed: backend-only."
5. Resolve blocking designer feedback before implementation. If the feedback
   reveals a product decision gap or conflict with `Context/spec.md` /
   `Context/design.md`, stop and ask Claude PM via Linear rather than letting
   implementers guess.
6. Split work by disjoint write scope. Prefer a two-lane split when one issue
   needs both server behavior and UI/client behavior: backend implementer for
   `Apps/backend`, frontend implementer for `Apps/frontend`, and
   `Apps/shared` assigned to exactly one lane only after a protocol checkpoint.
7. Move each active Linear issue to `In Progress` before spawning an
   implementer sub-agent for it.
8. If two implementers are spawned for the same issue, launch them in parallel
   in the same coordination pass. Give both the same Linear issue, paired role
   names, explicit non-overlapping write scopes, and a shared contract section.
   Frontend implementers must also receive the Designer sub-agent's notes.
9. Main implementer coordinates through Linear and `Context/` while sub-agents
   work. It does not edit `Apps/` directly unless the user explicitly
   overrides the workflow.
10. When backend/frontend sub-agents need a WebSocket or shared type change,
   both pause edits to `Apps/shared/**` until the main orchestrator assigns the
   shared protocol patch to exactly one lane. If the contract is ambiguous or
   would add a new event not covered by architecture, both stop and report the
   same PM question instead of inventing separate shapes.
11. When sub-agents finish, review their changed files together as one
   integration surface, run repo-level checks, send fixes back to sub-agents
   when needed, and move each issue to `In Review`.
12. Spawn testing and documentation sub-agents when useful:
   testing is read-only; documentation is docs-only.
13. Add an implementation-notes comment to every completed Linear issue. The
    comment must include a **Test cases / verification evidence** section that
    maps each acceptance criterion to either a named automated test/command or
    an explicit manual-verification note. Do not move an issue to `In Review`
    with only a generic "tests passed" note.
14. Leave final review/`Done` status to Claude PM unless the user explicitly
   asks otherwise.

## Designer sub-agent workflow

The Designer sub-agent is user-centric and design-thinking-oriented. It does
not re-own product requirements; it protects the experience implied by
`Context/spec.md`, `Context/architecture.md`, and `Context/design.md`.

Use this pass before frontend implementation when a task touches visible UI,
copy, interaction flow, information hierarchy, accessibility, or user-facing
states.

Input from the main implementer:

- Linear issue ID/title and acceptance criteria.
- The pre-implementation spec.
- Any relevant screenshots, current routes/components, or constraints.
- Known backend/protocol limits that affect what the UI can promise.

Designer output:

- User goal and likely user mindset.
- UX flow notes, including what should happen before, during, and after the
  main action.
- Required screen states: default, empty, loading, success, error, disabled,
  disconnected/reconnecting, and permission/capability limits where relevant.
- Product-writing guidance: labels, button text, helper text, error messages,
  and tone notes. Copy should be plain, calm, and specific.
- Accessibility notes: keyboard path, focus management, live-region needs,
  contrast/status-not-color-alone concerns, and screen-reader labels.
- Fit against `Context/design.md`: player-control safety, host-authoritative
  clarity, presence/sync visibility, chat-vs-voice distinction, and inline
  capability messaging.
- Blocking questions, if any. These must be framed for Claude PM and should
  not be silently resolved by implementers.

Designer rules:

- Stay user-centered: start from the user's goal, context, anxiety/confusion
  points, and fastest path to a successful listening session.
- Respect the design foundation in `Context/design.md`; do not invent a
  separate visual system or component philosophy.
- Do not add product scope beyond the Linear issue. Suggestions outside scope
  should be labeled follow-up, not required implementation.
- Do not edit app code. If assigned to write docs, write design notes only in
  the scope the main implementer provides.
- If design feedback conflicts with acceptance criteria or `Context/spec.md`,
  mark it as a PM decision instead of rewriting the issue.

## Paired backend/frontend implementation

Use this pattern whenever one Linear issue requires both server behavior and
client behavior but can keep file ownership separate.

| Lane | Owns | Avoids | Must coordinate on |
|---|---|---|---|
| Backend implementer | `Apps/backend/**`, backend tests/config, and `Apps/shared/**` only when assigned by the protocol checkpoint | `Apps/frontend/**` UI/client code | Event names, payload schemas, room-state semantics, validation through `parseClientEvent` |
| Frontend implementer | `Apps/frontend/**`, frontend tests/config, and `Apps/shared/**` only when assigned by the protocol checkpoint | `Apps/backend/**` server handlers and room state | Consuming shared types, display states for backend events, reconnection/resync behavior |

Parallel launch checklist:

1. Main orchestrator reads the Linear issue and writes a short split note:
   backend acceptance criteria, frontend acceptance criteria, shared contract,
   Designer sub-agent notes for frontend work, `Apps/shared` owner if changes
   are needed, and verification commands expected from each lane.
2. Spawn the backend implementer and frontend implementer in parallel.
3. Include the other lane's role, expected deliverable, and write scope in
   each prompt so each sub-agent knows what its partner is building.
4. Require both implementers to report any changed shared protocol shape in
   their final response.
5. Integrate only after both lanes finish or one lane reports a blocker.

Shared-contract rules:

- `Apps/shared/src/index.ts` remains the only WebSocket contract between apps.
- Every backend event handler must validate incoming events with
  `parseClientEvent` before touching payload fields.
- If either lane needs a protocol shape that does not exist yet, it must stop
  and ask the orchestrator to assign a shared-contract owner instead of
  creating local duplicate types or independent event shapes.
- If both lanes need to edit `Apps/shared/**`, pause parallel implementation
  for that file: let one lane own the shared change, then let the other lane
  consume it.

Recommended prompt placeholders for paired work:

- `<LANE>` — `backend` or `frontend`.
- `<PARTNER_LANE>` — the other implementer lane.
- `<SHARED_CONTRACT>` — event names, payload shapes, domain types, and any
  acceptance criteria that cross app boundaries.
- `<WRITE_SCOPE>` — a concrete file or directory list for that lane.

## Testing sub-agent workflow

Testing sub-agents are read-only by default. They may run tests, inspect code,
review acceptance criteria, and write their findings in their final response.
They must not update:

- `Apps/` source files.
- Linear issue descriptions/status/comments.
- `Context/*.md` files.
- Package scripts, configs, fixtures, or snapshots.

When the project becomes large enough to need formal end-to-end coverage,
spawn the E2E plan writer instead of a normal testing sub-agent. That role may
write only `Context/e2e-test-plan.md`. It writes the test plan, scenario matrix,
fixtures/data assumptions, and future automation approach, but still must not
edit application code or Linear issues.

## Documentation sub-agent workflow

Document writer sub-agents split documentation into two outputs:

- **What changed** — implementation summary, changed behavior, notable
  technical decisions, known limitations, and verification performed.
- **How to use the program** — developer or user instructions for running,
  configuring, and exercising the feature.

The document writer should update docs only. It must not modify application
code, Linear issues, product requirements, or architecture decisions unless the
main implementer explicitly assigns that write scope.

## Current recommended parallelization

Phase 1 starts with two independent tasks:

- Linear `11T-77` — room creation and anonymous join.
- Linear `11T-78` — real-time transport.

Good first sub-agent workflow:

| Agent | Task | Expected write scope |
|---|---|---|
| Main implementer / orchestrator | Linear issue selection and workflow coordination | Linear issue comments/status, `Context/` |
| Backend implementer | Linear `11T-78` | `Apps/backend/src/**`, backend tests, `Apps/shared/src/index.ts` only for agreed protocol/schema changes |
| Frontend implementer | Linear `11T-77` plus frontend side of `11T-78` if both are ready | `Apps/frontend/**`, frontend tests, no backend edits |
| Reviewer sub-agent | Review integrated backend/frontend diff after implementation | Read-only review against issue acceptance criteria |

If `11T-77` and `11T-78` both need the same shared protocol type, pause edits
to `Apps/shared/src/index.ts`, assign that shared contract to one lane, and
make the other lane consume it after the contract exists.

## Sub-agent rules

Every implementer sub-agent must:

- Read `AGENTS.md`, `Context/spec.md`, `Context/architecture.md`, the assigned
  Linear issue, and relevant `TODO(<issue-id>)` comments before editing (older
  scaffolding may still say `TODO(tasks/<filename>)` — treat those as
  equivalent to the corresponding issue ID).
- For frontend/user-facing work, read `Context/design.md` and the Designer
  sub-agent notes before editing.
- Work only on the assigned issue's acceptance criteria.
- Know whether they are the backend implementer, frontend implementer, or solo
  implementer for the issue.
- Respect the paired-lane write scope and do not edit the partner lane's files.
- Keep audio/video bytes out of storage and server paths.
- Preserve anonymous joining.
- Avoid hiding YouTube player controls.
- Stop and leave a `Blocked — needs PM input` comment on the Linear issue if a
  product decision is needed.
- Report any shared protocol/schema changes explicitly in the final response.
- Report test cases covered explicitly in the final response. Name automated
  tests where they exist, and call out any acceptance criterion covered only by
  manual verification.
- End with a short summary and a list of changed files.

Every reviewer sub-agent must:

- Review the diff against the assigned Linear issue and upstream docs.
- Lead with findings ordered by severity.
- Include file/line references.
- Say clearly when no blocking issues are found.
- Avoid broad refactors or product suggestions unless they affect acceptance.

## How to ask Codex to run this

This repo is configured to prefer this workflow by default. You can simply ask
for the next task:

```text
Continue the Listen Together implementation.
```

Or ask explicitly:

```text
Use the sub-agent workflow for the next ready Phase 1 issues. Start with 11T-77 and 11T-78 if both are still ready.
```

```text
Spawn implementer sub-agents for Linear 11T-77 and Linear 11T-78. Main Codex should coordinate only through Linear issue status/comments and Context/.
```

```text
For the next ready full-stack issue, spawn two implementer sub-agents in parallel: a backend implementer for Apps/backend and a frontend implementer for Apps/frontend. Run a protocol checkpoint first, assign Apps/shared to exactly one lane only if shared changes are needed, and make both agents coordinate through the main Codex orchestrator.
```

```text
After implementation, spawn a reviewer sub-agent to review 11T-78 against its acceptance criteria.
```

## Prompt templates

Reusable templates live in `prompts/subagents/`:

- `implement-task.md` — for a coding sub-agent.
- `designer-review.md` — for the pre-implementation Designer sub-agent pass.
- `backend-implement-task.md` — for backend/server implementer sub-agents.
- `frontend-implement-task.md` — for frontend/UI implementer sub-agents.
- `review-task.md` — for a review-only sub-agent.
- `testing.md` — for a read-only testing sub-agent.
- `e2e-plan-writer.md` — for future E2E plan writing in `Context/`.
- `document-writer.md` — for "what changed" and "how to use" documentation.
- `integration-lead.md` — for the main Codex coordinator.
