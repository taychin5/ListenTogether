# 04 — Open text chat

**Status:** todo
**Depends on:** 02
**Linear:** [11T-81](https://linear.app/11tt/issue/11T-81)
**Spec reference:** `Context/spec.md` P0 "Open text chat"

## Description

Every participant in a room can send/receive text chat with everyone else —
no permission gating on text (voice is gated, per Phase 3, but text never is).

## Acceptance criteria

- [ ] Any participant can send a chat message; all other participants in the
      same room receive it in real time via the WebSocket transport (task 02).
- [ ] Chat UI mounted in `Apps/frontend/app/room/[id]/page.tsx`.
- [ ] No chat message content is persisted server-side beyond an in-memory,
      capped history for late joiners (per spec.md non-goals — no
      recording/storage beyond what's needed for the live session).
- [ ] Basic abuse prevention: a naive rate limit (e.g., N messages per M
      seconds per participant) so one client can't flood the room.

## Implementation notes
<!-- filled in by Codex when moving to in-review -->

## Blocked — needs PM input
<!-- filled in by Codex if a decision is needed -->
