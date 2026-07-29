# Sub-Agent Workflow — Listen Together

This is the default implementation workflow for this project. It keeps Claude
as PM, Codex as the main orchestrator/implementer, and sub-agents as focused
helpers. Always start from this workflow when building the app; spawn
sub-agents when two or more tasks can move in parallel without touching the
same files or needing the same unresolved PM decision.

## Roles

| Role | Owner | Responsibility | Writes code? |
|---|---|---|---|
| PM | Claude | Owns `Context/spec.md`, `Context/architecture.md`, `tasks/*.md`, Linear, and product decisions | No |
| Main implementer | Codex | Chooses ready tasks, coordinates sub-agents, integrates changes, verifies the repo | Yes |
| Sub-agent implementer | Codex sub-agent | Completes one bounded task in an isolated workspace and reports changed files | Yes |
| Sub-agent reviewer | Codex sub-agent | Reviews a completed diff against one task's acceptance criteria | No, unless explicitly asked |

## When to use sub-agents

Always consider sub-agents before implementation. Use them for:

- Independent `todo` tasks whose dependencies are `done`.
- A reviewer pass while the main implementer continues non-overlapping work.
- Small investigations with clear outputs, such as "find all protocol files
  touched by task 05."

Do not use sub-agents for:

- Tasks blocked by `Context/spec.md` "Still Open" decisions.
- Work that requires changing the same files as another active agent.
- Work that needs a new WebSocket event type before the contract is proposed in
  `Apps/shared/src/index.ts`.
- Spotify Phase 2 or voice/moderation Phase 3 work before those tasks exist.

If no clean sub-agent split exists, still use this workflow: keep the main
Codex agent as orchestrator, implement locally, and optionally spawn a
review-only sub-agent after the diff exists.

## Default flow

1. Read `Context/spec.md`, `Context/architecture.md`, `AGENTS.md`, and
   `tasks/00-index.md`.
2. Pick all ready tasks: `Status: todo` and every dependency is `done`.
3. Split work by disjoint write scope. If two tasks need the same file, run one
   task first and assign review or investigation to the other sub-agent.
4. Mark each active task `Status: in-progress` before spawning an implementer
   sub-agent for it.
5. Give each sub-agent one task file, one write scope, and the stop conditions
   from `AGENTS.md`.
6. Main implementer does one task locally or prepares integration while
   sub-agents work.
7. When sub-agents finish, review their changed files, run repo-level checks,
   resolve conflicts, and update each task to `Status: in-review`.
8. Add `## Implementation notes` to every completed task.
9. Leave final review/`done` status to Claude PM unless the user explicitly
   asks otherwise.

## Current recommended parallelization

Phase 1 starts with two independent tasks:

- `tasks/01-room-creation-and-join.md`
- `tasks/02-realtime-transport.md`

Good first sub-agent workflow:

| Agent | Task | Expected write scope |
|---|---|---|
| Main implementer | `tasks/02-realtime-transport.md` | `Apps/backend/src/index.ts`, `Apps/frontend/lib/ws-client.ts`, shared protocol if needed |
| Sub-agent A | `tasks/01-room-creation-and-join.md` | `Apps/frontend/app/page.tsx`, room creation/join pages, auth-related frontend/backend glue |
| Sub-agent B | Review task 02 after implementation | Read-only review against task acceptance criteria |

If task 01 and task 02 both need the same shared protocol type, stop and
coordinate the `Apps/shared/src/index.ts` change first so both apps agree on
the contract.

## Sub-agent rules

Every implementer sub-agent must:

- Read `AGENTS.md`, `Context/spec.md`, `Context/architecture.md`, the assigned
  task file, and relevant `TODO(tasks/<filename>)` comments before editing.
- Work only on the assigned task's acceptance criteria.
- Keep audio/video bytes out of storage and server paths.
- Preserve anonymous joining.
- Avoid hiding YouTube player controls.
- Stop and write `## Blocked — needs PM input` if a product decision is needed.
- End with a short summary and a list of changed files.

Every reviewer sub-agent must:

- Review the diff against the assigned task file and upstream docs.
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
Use the sub-agent workflow for the next ready Phase 1 tasks. Start with task 01 and task 02 if both are still ready.
```

```text
Spawn a sub-agent for tasks/01-room-creation-and-join.md while you implement tasks/02-realtime-transport.md locally. Keep write scopes separate and integrate the result.
```

```text
After implementation, spawn a reviewer sub-agent to review task 02 against its acceptance criteria.
```

## Prompt templates

Reusable templates live in `prompts/subagents/`:

- `implement-task.md` — for a coding sub-agent.
- `review-task.md` — for a review-only sub-agent.
- `integration-lead.md` — for the main Codex coordinator.
