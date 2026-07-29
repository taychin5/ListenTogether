# 05 — YouTube sync via IFrame Player API

**Status:** todo
**Depends on:** 02
**Linear:** [11T-79](https://linear.app/11tt/issue/11T-79)
**Spec reference:** `Context/spec.md` P0 "YouTube sync via IFrame Player API"

## Description

All participants (no auth required) watch/listen to the same embedded
YouTube player, synced via the backend broadcasting play/pause/seek events.
This is the core Phase 1 sync engine — treat drift tolerance seriously.

## Acceptance criteria

- [ ] Host's play/pause/seek actions broadcast to all participants in the
      room within the acceptance window from spec.md: a lagging/reconnecting
      client resyncs to host position within 2 seconds.
- [ ] YouTube IFrame Player API embedded per ToS — never overlaid or
      obscured by app UI (this is a hard requirement, not a nice-to-have).
- [ ] `resync:request` client event (already stubbed in
      `Apps/shared/src/index.ts` and `Apps/backend/src/index.ts`)
      returns current `PlaybackState` and the client seeks to it.
- [ ] No video/audio bytes cached or proxied server-side — only
      `externalId`/timestamps in `PlaybackState`/`QueueItem`.

## Notes for implementer

- Median drift target from spec.md is under 2.5s for YouTube rooms — if your
  approach can't hit that with simple broadcast + client-side seek
  correction, flag it rather than quietly shipping something worse.

## Implementation notes
<!-- filled in by Codex when moving to in-review -->

## Blocked — needs PM input
<!-- filled in by Codex if a decision is needed -->
