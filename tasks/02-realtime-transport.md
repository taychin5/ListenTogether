# 02 — Real-time transport (WebSocket layer)

**Status:** todo
**Depends on:** none
**Linear:** [11T-78](https://linear.app/11tt/issue/11T-78)
**Spec reference:** `Context/spec.md` P0 "Real-time transport via WebSockets"

## Description

All room state (playback sync events, presence, chat, queue updates) must be
delivered over a persistent WebSocket connection per client — no polling.
`Apps/backend/src/index.ts` already has a scaffold with `room:join` and
`chat:send` partially wired; this task is about hardening it into a real
transport layer other tasks build on.

## Acceptance criteria

- [ ] Client connects once per session and all room events (presence, chat,
      queue, playback) flow over that single socket — verify no polling
      endpoints exist for these.
- [ ] Reconnect/backoff logic in `Apps/frontend/lib/ws-client.ts` — a dropped
      connection retries automatically and re-sends `room:join`.
- [ ] Server-side fan-out (`broadcast` in `Apps/backend/src/index.ts`)
      scoped correctly per room — a client in room A never receives room B's
      events.
- [ ] Malformed client messages produce a `{ type: "error" }` response, not a
      server crash.
- [ ] Every incoming event is validated against `parseClientEvent`
      (`Apps/shared`) before any handler logic runs — invalid payloads get
      `{ type: "error" }` and are dropped (`Context/architecture.md` §9).
- [ ] CORS origin is read from `FRONTEND_ORIGIN` (not left as `"*"`) for
      any non-local run (§9).
- [ ] `GET /healthz` returns 200 + room count, separate from the Socket.IO
      path (§10).
- [ ] Connection/disconnect/room-lifecycle events are logged with
      structured fields (roomId/participantId), not ad hoc `console.log`
      (§10).
- [ ] Automated integration test: real `socket.io-client` instances confirm
      a client in room A never receives room B's events (§11) — this is the
      one acceptance criterion above that must be a test, not a manual check.

## Notes for implementer

- In-memory room store (`Apps/backend/src/rooms.ts`) is a known Phase 1
  simplification — don't add Redis/Postgres here unless the PM asks; that's
  a separate future task once horizontal scaling matters.
- Zod validation (`parseClientEvent`) and structured logging (`pino`) are
  already wired into the scaffold — extend the existing pattern rather than
  introducing a second one.

## Implementation notes
<!-- filled in by Codex when moving to in-review -->

## Blocked — needs PM input
<!-- filled in by Codex if a decision is needed -->
