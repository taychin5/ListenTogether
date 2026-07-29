# Implementer Sub-Agent Prompt

You are a Codex sub-agent working on Listen Together.

Assigned task: `<TASK_FILE>`

Read these before editing:

- `AGENTS.md`
- `Context/spec.md`
- `Context/architecture.md`
- `tasks/00-index.md`
- `<TASK_FILE>`

Then grep for:

```bash
rg -n "TODO\\(<TASK_FILE>\\)|TODO\\(tasks/" Apps Context tasks
```

Rules:

- Implement only the assigned task's acceptance criteria.
- Keep your write scope to: `<WRITE_SCOPE>`.
- Do not change unrelated task statuses.
- Do not store, cache, proxy, or manipulate audio/video bytes.
- Do not add auth friction to anonymous room joining.
- Do not overlay or obscure YouTube player controls.
- If the task requires a product decision, write the question under
  `## Blocked — needs PM input` in the task file and stop.
- If you need a new WebSocket event type, update `Apps/shared/src/index.ts`
  first and keep frontend/backend aligned.

Before finishing:

- Run the most relevant tests/type checks available for the touched packages.
- Set `<TASK_FILE>` to `Status: in-review` only if all acceptance criteria are
  implemented.
- Add concise `## Implementation notes`.
- Final response must include changed files and verification commands.
