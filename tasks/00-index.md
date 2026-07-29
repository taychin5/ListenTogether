# Task backlog — Phase 1 (MVP: YouTube-only sync)

Source: `Context/spec.md`, Phase 1 scope from "Timeline Considerations".
**Linear is now source of truth** — project "Listen Together", team 11TT,
milestone "Phase 1 — MVP (YouTube sync)". These files are a local mirror for
Codex (see `CLAUDE.md` "Task tracking"); keep `Status` here in sync with the
linked issue's Linear status.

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

| # | Task | Linear | Status |
|---|------|--------|--------|
| 01 | Room creation (login-gated) + anonymous join | [11T-77](https://linear.app/11tt/issue/11T-77) | todo |
| 02 | Real-time transport (WebSocket layer) | [11T-78](https://linear.app/11tt/issue/11T-78) | todo |
| 03 | Public room list | [11T-80](https://linear.app/11tt/issue/11T-80) | todo |
| 04 | Open text chat | [11T-81](https://linear.app/11tt/issue/11T-81) | todo |
| 05 | YouTube sync via IFrame Player API | [11T-79](https://linear.app/11tt/issue/11T-79) | todo |
| 06 | Shared queue | [11T-82](https://linear.app/11tt/issue/11T-82) | todo |
