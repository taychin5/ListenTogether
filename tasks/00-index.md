# Task backlog — Phase 1 (MVP: YouTube-only sync)

Source: `Context/spec.md`, Phase 1 scope from "Timeline Considerations".
Maintained here as markdown until Linear is connected (see `CLAUDE.md`).

Suggested build order (respects `Depends on`):

1. `01-room-creation-and-join.md` — no deps
2. `02-realtime-transport.md` — no deps (parallel with #1)
3. `03-public-room-list.md` — depends on 01, 02
4. `04-open-text-chat.md` — depends on 02
5. `05-youtube-sync.md` — depends on 02
6. `06-shared-queue.md` — depends on 02, 05

Phase 2 (Spotify sync) and Phase 3 (voice, moderation, age-restriction) are
intentionally not broken into tasks yet — don't start them until Phase 1 is
done and the Phase 2 business/quota prerequisite (see spec.md) is addressed.

| # | Task | Status |
|---|------|--------|
| 01 | Room creation (login-gated) + anonymous join | todo |
| 02 | Real-time transport (WebSocket layer) | todo |
| 03 | Public room list | todo |
| 04 | Open text chat | todo |
| 05 | YouTube sync via IFrame Player API | todo |
| 06 | Shared queue | todo |
