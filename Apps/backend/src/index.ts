// Listen Together — real-time room server (Phase 1: YouTube-only sync).
// Stack: Socket.IO on Bun — see Context/architecture.md §0 for why (rooms
// replace manual fan-out, built-in reconnect, official Bun engine).
// This is a scaffold, not a finished implementation. Each TODO below maps to
// a task file in /tasks (mirrored from Linear) — see AGENTS.md for how
// implementation work is picked up.

import { Server } from "socket.io";
import { BunEngine } from "@socket.io/bun-engine";
import pino from "pino";
import {
  parseClientEvent,
  type WSClientEvent,
  type WSServerEvent,
  type Participant,
} from "@listen-together/shared";
import { createRoom, getRoom, listPublicRooms, removeParticipant, roomCount } from "./rooms";

const PORT = Number(process.env.WS_PORT ?? 8080);

// See Context/architecture.md §10 — structured logs, never chat content.
const log = pino({ level: process.env.LOG_LEVEL ?? "info" });

const io = new Server({
  // See Context/architecture.md §9 — "*" is a dev-only placeholder. Set
  // FRONTEND_ORIGIN before any non-local deployment.
  cors: { origin: process.env.FRONTEND_ORIGIN ?? "*" },
});
const engine = new BunEngine();
io.bind(engine);

// Track which room/participant each socket belongs to for cleanup on close.
const socketMeta = new Map<string, { roomId: string; participantId: string }>();

function emit<T extends WSServerEvent>(socketId: string, event: T) {
  io.to(socketId).emit(event.type, event);
}

function broadcastToRoom(roomId: string, event: WSServerEvent) {
  // Room-scoped fan-out via Socket.IO's room primitive (Set membership, not
  // an O(n) scan over every connected client) — see Context/architecture.md §2.
  io.to(roomId).emit(event.type, event);
}

io.on("connection", (socket) => {
  log.info({ socketId: socket.id }, "socket connected");

  const handle = (event: WSClientEvent) => {
    switch (event.type) {
      case "room:join": {
        // TODO(tasks/01-room-creation-and-join.md): validate room exists,
        // enforce login-required-to-create vs anonymous-join per spec.md.
        // See Context/architecture.md §9 — room IDs should end up
        // server-generated at creation time; this create-if-missing
        // fallback is a Phase 1 placeholder, not the final auth boundary.
        let state = getRoom(event.roomId);
        if (!state) {
          state = createRoom({
            id: event.roomId,
            name: event.roomId,
            hostId: "unknown",
            platform: "youtube",
            isPublic: true,
            createdAt: new Date().toISOString(),
          });
        }
        const participant: Participant = {
          id: crypto.randomUUID(),
          displayName: event.displayName,
          roomId: event.roomId,
          isHost: state.participants.size === 0,
          canTalk: false,
          connectedAt: new Date().toISOString(),
        };
        state.participants.set(participant.id, participant);
        socketMeta.set(socket.id, { roomId: event.roomId, participantId: participant.id });
        socket.join(event.roomId);
        log.info({ roomId: event.roomId, participantId: participant.id }, "participant joined");
        broadcastToRoom(event.roomId, {
          type: "presence:update",
          roomId: event.roomId,
          participants: Array.from(state.participants.values()),
        });
        break;
      }

      case "chat:send": {
        // TODO(tasks/04-open-text-chat.md): add per-participant rate
        // limiting (Context/architecture.md §9) before public launch.
        const meta = socketMeta.get(socket.id);
        if (!meta) return;
        const state = getRoom(event.roomId);
        const participant = state?.participants.get(meta.participantId);
        if (!state || !participant) return;
        // Log metadata only — never the message body (§10).
        log.info(
          { roomId: event.roomId, participantId: participant.id, length: event.body.length },
          "chat message sent",
        );
        broadcastToRoom(event.roomId, {
          type: "chat:message",
          message: {
            id: crypto.randomUUID(),
            roomId: event.roomId,
            participantId: participant.id,
            displayName: participant.displayName,
            body: event.body,
            sentAt: new Date().toISOString(),
          },
        });
        break;
      }

      case "queue:add": {
        // TODO(tasks/06-shared-queue.md): implement add/advance-on-end logic.
        break;
      }

      case "playback:control": {
        // TODO(tasks/05-youtube-sync.md): broadcast play/pause/seek to all
        // participants in the room; this is the core sync engine. Also the
        // right place to log time-to-first-synced-playback (§10).
        break;
      }

      case "resync:request": {
        // TODO(tasks/05-youtube-sync.md): respond with current PlaybackState
        // so a reconnecting/lagging client can seek to host position. Log
        // the reported drift here too — it's one of spec.md's success
        // metrics (§10).
        break;
      }

      case "room:leave": {
        const meta = socketMeta.get(socket.id);
        if (meta) {
          removeParticipant(meta.roomId, meta.participantId);
          socket.leave(meta.roomId);
        }
        break;
      }
    }
  };

  // Socket.IO dispatches by event name. Every payload is validated against
  // the shared Zod schema before it reaches `handle` — see
  // Context/architecture.md §9 "Validate at the WS boundary". Invalid
  // payloads get an {type: "error"} reply and are dropped, never processed.
  const eventTypes: WSClientEvent["type"][] = [
    "room:join",
    "room:leave",
    "chat:send",
    "queue:add",
    "playback:control",
    "resync:request",
  ];
  eventTypes.forEach((type) => {
    socket.on(type, (payload: unknown) => {
      const event = parseClientEvent({ ...(payload as object), type });
      if (!event) {
        log.warn({ socketId: socket.id, type }, "rejected invalid event payload");
        emit(socket.id, { type: "error", message: `invalid payload for ${type}` });
        return;
      }
      handle(event);
    });
  });

  socket.on("error", (err) => {
    log.error({ socketId: socket.id, err }, "socket error");
    emit(socket.id, { type: "error", message: "invalid event" });
  });

  socket.on("disconnect", () => {
    log.info({ socketId: socket.id }, "socket disconnected");
    const meta = socketMeta.get(socket.id);
    if (!meta) return;
    socketMeta.delete(socket.id);
    removeParticipant(meta.roomId, meta.participantId);
    const state = getRoom(meta.roomId);
    if (state) {
      broadcastToRoom(meta.roomId, {
        type: "presence:update",
        roomId: meta.roomId,
        participants: Array.from(state.participants.values()),
      });
    }
  });
});

const { fetch: engineFetch, websocket } = engine.handler();

Bun.serve({
  port: PORT,
  websocket,
  // §10 — liveness probe for Fly.io/Railway, separate from the Socket.IO
  // path. Anything not /healthz falls through to the Socket.IO engine.
  fetch(req, server) {
    const url = new URL(req.url);
    if (url.pathname === "/healthz") {
      return Response.json({ status: "ok", rooms: roomCount() });
    }
    return engineFetch(req, server);
  },
});

log.info({ port: PORT }, "backend listening (Socket.IO on Bun)");

// Exported for a future HTTP route (Apps/frontend) to read the public room list
// without going through a socket — see tasks/03-public-room-list.md.
export { listPublicRooms };
