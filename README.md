# Listen Together

Synchronized music/video listening rooms — Spotify + YouTube. See
`Context/spec.md` for the full product spec.

## Workflow

This repo is set up for a two-agent workflow:

- **Claude (PM)** — owns `Context/spec.md` and the Linear backlog, reviews
  implementation, resolves open questions. Playbook: `CLAUDE.md`.
- **Codex (implementer)** — picks up issues from Linear, implements
  against their acceptance criteria, flags blockers back to the PM.
  Instructions: `AGENTS.md`.

Start with Linear project "Listen Together" (team 11TT) for the current
backlog and build order — there is no local task mirror. Codex implementation
should default to `Context/sub-agent-workflow.md`; use the templates in
`prompts/subagents/` for implementer and reviewer sub-agents.
The main Codex agent coordinates through Linear issue status/comments and
`Context/`; application code changes are delegated to implementer sub-agents.

## Structure

```
Apps/frontend    Next.js 14 (App Router, TS, Tailwind) — frontend server
Apps/backend     Socket.IO on Bun — room/presence/chat/queue state
Apps/shared      Shared TypeScript types + WebSocket protocol
Context/spec.md          Product spec (source of truth for requirements)
Context/architecture.md  System architecture (source of truth for design)
Context/design.md        Visual/UX design system (tokens, components, screen patterns)
```

## Local dev

Requires [Bun](https://bun.sh) installed for `Apps/backend` (Socket.IO on
Bun — see `Context/architecture.md` §0 for why) alongside Node for the rest.

```bash
npm install
npm run dev:backend    # starts the Socket.IO server on :8080 (via Bun)
npm run dev:frontend   # starts Next.js on :3000
```

Copy `Apps/frontend/.env.example` to `Apps/frontend/.env.local` and fill in as needed
(YouTube API key for Phase 1; Spotify credentials are Phase 2 — see
`Context/spec.md` Timeline Considerations for the Spotify API quota
constraint before building against it).

## Status

Phase 1 (MVP, YouTube-only sync) scaffold only — no features implemented yet.
See Linear project "Listen Together" (team 11TT), issues 11T-77 through
11T-82.
