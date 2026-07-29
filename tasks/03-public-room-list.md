# 03 — Public room list

**Status:** todo
**Depends on:** 01, 02
**Linear:** [11T-80](https://linear.app/11tt/issue/11T-80)
**Spec reference:** `Context/spec.md` P0 "Public room list"

## Description

Users can browse a list of currently active/joinable rooms, showing at
minimum: room name/host, participant count, and streaming platform
(Spotify or YouTube).

## Acceptance criteria

- [ ] `Apps/frontend/app/rooms/page.tsx` fetches and renders real rooms (replacing
      the current placeholder) with name/host, participant count, platform.
- [ ] List updates without a manual page refresh when a room's participant
      count changes (reasonable polling interval or WebSocket-driven is fine
      — this list itself isn't latency-sensitive like playback sync is).
- [ ] Only rooms with `isPublic: true` appear in the list.

## Blocking open question (resolve before marking done)

Spec.md flags: rooms are discoverable by default via this list — do we need
a private/unlisted room toggle for hosts who don't want their room public?
This affects the data model (`Room.isPublic` already exists in
`Apps/shared`, but the host-facing UI/flow to set it doesn't). **Do not
ship this task without the PM confirming the toggle's UX**, since retrofitting
it after rooms are already publicly listed is worse than deciding now.

## Implementation notes
<!-- filled in by Codex when moving to in-review -->

## Blocked — needs PM input
<!-- filled in by Codex if a decision is needed -->
