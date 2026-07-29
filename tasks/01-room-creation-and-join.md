# 01 — Room creation (login-gated) + anonymous join

**Status:** todo
**Depends on:** none
**Linear:** [11T-77](https://linear.app/11tt/issue/11T-77)
**Spec reference:** `Context/spec.md` P0 "Room creation requires login; joining does not"

## Description

A host must be logged in to create a room. Participants join via link/code
with no account required. This task covers auth for hosts, room record
creation, and the join flow — not the room list UI (that's task 03) or any
real-time state (that's task 02).

## Acceptance criteria

- [ ] A logged-out user attempting to create a room is prompted to log in
      before a room is created.
- [ ] A logged-in host can create a room and receives a shareable link/code.
- [ ] A participant opening that link/code can join without creating an
      account or logging in.
- [ ] The created `Room` record matches the shape in
      `Apps/shared/src/index.ts` (id, name, hostId, platform, isPublic,
      createdAt).

## Notes for implementer

- Auth provider isn't decided yet — if you need to pick one (e.g. NextAuth
  with a simple email/OAuth provider), that's fine, but flag the choice in
  `## Implementation notes` so the PM can confirm it doesn't conflict with
  anything.
- `isPublic` defaults to `true` for now — the private/unlisted toggle is a
  blocking open question for task 03, not this one.

## Implementation notes
<!-- filled in by Codex when moving to in-review -->

## Blocked — needs PM input
<!-- filled in by Codex if a decision is needed -->
