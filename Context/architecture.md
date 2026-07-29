# Architecture — Listen Together

Companion to `spec.md`. This is upstream of implementation: Codex builds
against this structure, not an ad hoc one it invents per task. If a task
seems to require deviating from this doc, that's a PM decision (see
`AGENTS.md` "When to stop and ask the PM"), not a judgment call to make
silently.

Scope: Phase 1 (YouTube-only MVP) in full detail. Phase 2 (Spotify) and
Phase 3 (voice/moderation) are sketched at the end so Phase 1 doesn't
accidentally foreclose them.

## 0. Stack decision (revised 2026-07-30)

The initial scaffold used the raw `ws` library on plain Node for
`Apps/backend`. Researched alternatives before any real implementation work
started on top of it (Linear 11T-78 is still `Todo`), so revising now costs
nothing. **Two changes, both low-risk swaps on top of the existing
structure — not a rewrite:**

1. **`ws` → Socket.IO** for `Apps/backend`. Socket.IO gives us **rooms**
   (`socket.join(roomId)`, `io.to(roomId).emit(...)`) as a first-class
   primitive, which replaces the manual `wss.clients.forEach(...)` fan-out
   loop in the original scaffold (that loop was already flagged as an O(n)
   TODO — Socket.IO's room membership is a Set lookup, not a full scan) and
   built-in reconnect/backoff on the client, which task 02's acceptance
   criteria already require and the original scaffold left as a TODO in
   `lib/ws-client.ts`. The tradeoff is throughput ceiling: `uWebSockets.js`
   handles 5–10x more concurrent connections at high scale, but that
   advantage only matters in the tens-of-thousands-of-connections range —
   nowhere near Phase 1's expected room counts — and it's a lower-level API
   that would require hand-rolling the exact reconnect/room logic Socket.IO
   gives us for free. Socket.IO is also what this team already ships on
   another real-time project (KonKarbKorn, Node + Express + Socket.IO), so
   this keeps real-time-stack knowledge shared across projects instead of
   introducing a second pattern to maintain.
2. **Node → Bun** as the runtime for `Apps/backend` (and the dev toolchain
   generally). Benchmarked WebSocket workloads show Bun handling ~2.8x more
   messages/sec at ~30% lower memory than Node for this exact workload
   shape, and Socket.IO now ships an official Bun engine
   (`@socket.io/bun-engine`), so this isn't a compatibility gamble. Bun also
   replaces `tsx`/`ts-node` for dev (native TS execution) and can run/install
   the whole repo, so it simplifies tooling, not just runtime performance.
   Code stays Node-API-compatible so it still runs on plain Node if a target
   host doesn't support Bun — this is a runtime swap, not a lock-in.

**Considered and rejected for now** (revisit only if Phase 1 traffic
assumptions change materially):

- **Elixir/Phoenix Channels** — wins decisively on raw scale (Phoenix has
  demonstrated ~2M concurrent connections on one machine vs. ~100k for a
  well-tuned Node server) and has strong fault-tolerance properties. Not
  worth it here: it's a full language/runtime switch with no existing team
  familiarity (the team's other real-time project is Node-based), and
  Phase 1's scale target doesn't come close to needing BEAM-level connection
  density. This is the escape hatch if the product needs to scale to
  hundreds of thousands of concurrent listeners — not a Phase 1 concern.
- **Cloudflare PartyKit / Durable Objects** — the "one Durable Object per
  room" model maps unusually well to our per-`Room` state, and it's actively
  maintained post-Cloudflare-acquisition. Rejected for now because it means
  rewriting the backend against a different programming model (Durable
  Objects, not plain Node/Socket.IO) and taking on Cloudflare-specific
  infrastructure lock-in before Phase 1 has even shipped. Worth reconsidering
  if/when horizontal scaling becomes the binding constraint (see §3).
- **Frontend framework swap (Next.js → Vite+React)** — Vite is the better
  fit in the abstract for a non-SEO, room-based app (faster dev server,
  fewer opinions), but `Apps/frontend` already has a working App Router
  scaffold and the win is mostly dev-server speed, not runtime efficiency.
  Not worth the rewrite cost right now; revisit only if Next.js-specific
  friction (not perf) actually shows up during implementation.

## 1. System context

```mermaid
flowchart LR
    subgraph Client["Participant's browser"]
        UI["Apps/frontend (Next.js)"]
        YT["YouTube IFrame Player"]
        UI --- YT
    end

    UI <-->|WebSocket| WS["Apps/backend\n(Node WS server)"]
    UI -->|OAuth login, host only| Auth["Auth provider\n(NextAuth or similar)"]
    WS -.->|Phase 2| SpotifyAPI["Spotify Web API /\nWeb Playback SDK"]
    UI -->|embed, no server hop| YouTubeCDN["YouTube\n(video/audio stream)"]

    style SpotifyAPI stroke-dasharray: 5 5
```

Key point the diagram encodes: **video/audio never touches our backend.**
The WS server only ever carries small JSON control messages (play/pause/seek,
chat text, queue metadata, presence). This is the mechanism behind spec.md's
"no content caching/storage" non-goal — it's architectural, not a policy we
have to remember to enforce.

## 2. Components

| Component | Responsibility | Does NOT do |
|---|---|---|
| `Apps/frontend` | Room UI, YouTube IFrame mount, chat/queue/presence rendering, WS client (`lib/ws-client.ts`) | Hold authoritative room state — it's a view over what the backend broadcasts |
| `Apps/backend` | Authoritative room state (presence, chat history, queue, playback position), Socket.IO room-scoped fan-out, room lifecycle | Store audio/video, run the YouTube player itself |
| `Apps/shared` | `WSClientEvent`/`WSServerEvent` protocol, domain types (`Room`, `Participant`, `ChatMessage`, `QueueItem`, `PlaybackState`) | Contain any runtime logic — types only |

**Why a separate backend process instead of Next.js API routes:** Next.js
API routes/serverless functions don't hold a persistent connection well: a
WebSocket needs one long-lived process per connection, which doesn't fit the
request/response, cold-start model most Next.js hosting (Vercel) uses. Hence
`Apps/backend` is a standalone Bun process running Socket.IO — see §0 for
why, §6 for deployment.

**Note on the event names:** `WSClientEvent`/`WSServerEvent` in
`Apps/shared` describe the message *shapes*, not a literal raw-WebSocket
transport — Socket.IO carries them as typed events (`socket.emit(event.type,
event)` / `socket.on(event.type, handler)`), and per-room delivery uses
Socket.IO's room primitive (`socket.join(roomId)`) instead of the app
tracking room membership itself.

## 3. Data model

Canonical definitions live in `Apps/shared/src/index.ts`; this is the
narrative version.

- **Room** — id, name, hostId, platform (`youtube` | `spotify`), `isPublic`,
  createdAt. One room = one listening session.
- **Participant** — id, displayName, roomId, isHost, canTalk (Phase 3 stub,
  always `false` in Phase 1), connectedAt. Ephemeral — created on
  `room:join`, removed on disconnect. Not a user account; a room can have
  participants who never logged in (per spec.md's anonymous-join requirement).
- **ChatMessage** — id, roomId, participantId, displayName, body, sentAt.
  Kept in a capped in-memory list per room for late joiners, never persisted
  beyond that (spec.md non-goal).
- **QueueItem** — id, roomId, platform, externalId (YouTube video ID /
  Spotify URI), title, addedByParticipantId, addedAt.
- **PlaybackState** — roomId, currentQueueItemId, positionMs, isPlaying,
  updatedAt. The single source of truth for "what should be playing right
  now" — every client's local player is a follower of this, never the other
  way around (see §5).

All of the above are **metadata only** — no audio/video bytes, consistent
with spec.md's non-goals.

### Storage (Phase 1)

`Apps/backend/src/rooms.ts` holds everything in a `Map<roomId, RoomState>`
in process memory. This is intentional for Phase 1: single-process, no
external dependency, fastest to build against. It means:

- Room state is lost on server restart. Acceptable for Phase 1 — no
  cross-session persistence requirement in spec.md P0.
- Can't horizontally scale `Apps/backend` past one process (a participant's
  socket and their room's state must live in the same process). Fine at
  MVP traffic; if that changes, the concrete fix is `@socket.io/redis-adapter`
  (all instances share a Redis pub/sub channel so `io.to(roomId).emit(...)`
  reaches sockets connected to any instance) plus moving `rooms.ts`'s state
  into Redis itself. The `rooms.ts` interface (`createRoom`, `getRoom`,
  `listPublicRooms`, `removeParticipant`) is deliberately the seam where that
  swap happens later, so don't leak `Map` access outside that file.

## 4. Real-time protocol

One WebSocket connection per client, opened on entering a room, closed on
leaving. All messages are JSON, discriminated by `type`. Full type
definitions: `Apps/shared/src/index.ts` (`WSClientEvent`, `WSServerEvent`).

### 4.1 Join flow

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Apps/backend

    C->>S: WS connect
    C->>S: {type: "room:join", roomId, displayName}
    S->>S: create/find room, add Participant
    S-->>C: {type: "presence:update", participants}
    S-->>OtherClients: {type: "presence:update", participants}
```

First participant to join becomes host (`isHost: true`) — see §5 for why
host status matters for sync.

### 4.2 Playback sync flow (the core Phase 1 mechanic)

```mermaid
sequenceDiagram
    participant Host
    participant S as Apps/backend
    participant P1 as Participant 1
    participant P2 as Participant 2

    Host->>S: {type: "playback:control", action: "play"}
    S->>S: update PlaybackState
    S-->>Host: {type: "playback:update", state}
    S-->>P1: {type: "playback:update", state}
    S-->>P2: {type: "playback:update", state}
    Note over P1,P2: each client seeks its own YouTube IFrame<br/>player to state.positionMs
```

**Host-authoritative model:** only the host's `playback:control` events
mutate `PlaybackState` in Phase 1. Participants' players are always
followers. This is a scope decision, not just an implementation detail —
it's what keeps the sync problem tractable (one writer, many readers) and
matches spec.md's user story ("As a host, I want to... my friends can join
and immediately know what we're listening to"). If a future task wants
participant-initiated playback control, that changes this model and needs a
PM decision, not a quiet addition in `Apps/backend/src/index.ts`.

**Resync:** a client that suspects it's drifted (reconnect, tab backgrounded,
etc.) sends `resync:request`; server replies with current `PlaybackState`
and the client hard-seeks. Target from spec.md: resync within 2s of
reconnecting for YouTube rooms.

### 4.3 Chat and queue flows

Structurally identical to §4.2 but simpler: any participant (not just host)
can originate `chat:send` / `queue:add`, server broadcasts the result
(`chat:message` / `queue:update`) to everyone in the room. No authority
distinction — this is what "open text chat, no permission gating" (spec.md
P0) means architecturally: chat has no host-only write path at all, unlike
playback.

## 5. Sync engine design notes

Drift tolerance targets (spec.md Success Metrics): under 1.5s for Spotify
Premium rooms (Phase 2), under 2.5s for YouTube rooms (Phase 1). For Phase 1:

- Broadcast latency (server fan-out) is the main controllable variable —
  keep `Apps/backend` doing minimal work per message (no synchronous I/O
  between receiving `playback:control` and broadcasting `playback:update`).
- Client-side: correct for the broadcast's own latency by including a
  server timestamp in `PlaybackState.updatedAt` and having the client adjust
  its seek target by elapsed time since that timestamp, rather than seeking
  to a stale position. (Not yet in the `PlaybackState` type as a distinct
  field — `updatedAt` already exists and should be used this way; flag in
  `tasks/05-youtube-sync.md` / 11T-79 if this needs a dedicated field.)
- Do not build periodic/heartbeat position broadcasts in Phase 1 — spec.md
  only requires correction on drift-detection or resync-request, not
  continuous polling (which would also violate the "WebSocket not polling"
  P0 requirement in spirit, since it's the same anti-pattern one layer up).

## 6. Auth boundary

- **Room creation requires login.** Host authenticates (provider TBD —
  `tasks/01-room-creation-and-join.md` / 11T-77 flags this as an open
  implementation choice, not a fixed decision).
- **Joining never requires login.** A participant is just a WS connection +
  a `displayName` string. No participant account model exists in Phase 1.
- Consequence for the data model: `Participant.id` is a per-connection
  identifier, not a user account ID. Don't conflate the two later when
  Phase 2 Spotify auth (`SPOTIFY_CLIENT_ID` — see `Apps/frontend/.env.example`)
  is added — Spotify auth is per-participant-per-room (each Premium user
  links their own account to sync), separate from the host-login system.

## 7. Deployment sketch (not yet built — for planning)

- `Apps/frontend`: static/SSR Next.js, deployable to any Node host or
  Vercel-style platform.
- `Apps/backend`: long-lived Bun process (Node-compatible fallback if a
  target host lacks Bun support), needs a host that supports persistent
  WebSocket connections (not a serverless/functions platform) — e.g. Fly.io
  or Railway, both of which run Bun without issue. `WS_PORT` env var already
  wired (`Apps/backend/src/index.ts`).
- These are two separate deployables from day one, even in local dev
  (`bun run dev:frontend` / `bun run dev:backend`) — don't merge them into
  one process later without a PM decision, since it changes the scaling
  story in §3.

## 8. Forward-looking: Phase 2 (Spotify) and Phase 3 (voice/moderation)

Not building these now — noted so Phase 1 doesn't box them out.

- **Phase 2 (Spotify):** adds a second sync path alongside YouTube, not a
  replacement. `Room.platform` already models this as a per-room choice.
  Each Premium participant authorizes their own Spotify account (OAuth);
  `Apps/backend` issues Web API play/pause/seek calls per participant using
  the same `PlaybackState` broadcast as the trigger — the host-authoritative
  model in §5 extends directly. Hard constraint: Development Mode / ≤25
  allowlisted Client IDs until the business+250k MAU gate is met (spec.md
  Timeline Considerations) — don't architect for unlimited concurrent
  Spotify users yet.
- **Phase 3 (voice):** `Participant.canTalk` already exists as a stub field.
  Actual transport (likely WebRTC, not the JSON WebSocket channel — voice
  needs a fundamentally different transport than control messages) and the
  permission-granting mechanism are both open design questions per spec.md
  "Still Open" — don't let a Phase 1/2 task pre-decide either.
