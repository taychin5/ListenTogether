# 06 — Shared queue

**Status:** todo
**Depends on:** 02, 05
**Linear:** [11T-82](https://linear.app/11tt/issue/11T-82)
**Spec reference:** `Context/spec.md` P0 "Shared queue"

## Description

Any participant can add a track/video to the queue; the queue advances
automatically when a track ends.

## Acceptance criteria

- [ ] Any participant (not just host) can add a `QueueItem` to the room's
      queue.
- [ ] Queue broadcasts to all participants via `queue:update`
      (`Apps/shared/src/index.ts`), not polling.
- [ ] When the currently playing item ends, the server advances to the next
      queue item and broadcasts a `playback:update` automatically — no host
      action required.
- [ ] Empty queue behavior is defined (e.g., playback stops, room shows an
      "add something to the queue" state) — don't leave it undefined.

## Implementation notes
<!-- filled in by Codex when moving to in-review -->

## Blocked — needs PM input
<!-- filled in by Codex if a decision is needed -->
