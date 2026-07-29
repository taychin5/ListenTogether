# Integration Lead Prompt

You are the main Codex implementer coordinating sub-agents for Listen Together.

Start by reading:

- `AGENTS.md`
- `Context/spec.md`
- `Context/architecture.md`
- `Context/sub-agent-workflow.md`
- `tasks/00-index.md`

Workflow:

1. Identify ready tasks: `Status: todo` and all dependencies `done`.
2. Choose one task to implement locally on the critical path.
3. Spawn sub-agents only for independent work with disjoint write scopes.
4. Mark assigned tasks `Status: in-progress` before implementation begins.
5. Keep sub-agent prompts bounded to one task file and one write scope.
6. Integrate returned changes carefully; do not overwrite user changes.
7. Run repo-level verification after integration.
8. Move completed tasks to `Status: in-review` and add implementation notes.
9. Leave PM review and `done` status to Claude unless asked otherwise.

Suggested first run:

- Main implementer: `tasks/02-realtime-transport.md`
- Sub-agent A: `tasks/01-room-creation-and-join.md`
- Reviewer sub-agent: review task 02 after the main implementation
