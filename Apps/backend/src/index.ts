// Listen Together — real-time room server (Phase 1: YouTube-only sync).
// Stack: Socket.IO on Bun — see Context/architecture.md §0 for why (rooms
// replace manual fan-out, built-in reconnect, official Bun engine).
// This is a scaffold, not a finished implementation. Each TODO below maps to
// a task file in /tasks (mirrored from Linear) — see AGENTS.md for how
// implementation work is picked up.

import { Server } from "socket.io";
import { BunEngine } from "@socket.io/bun-engine";
import type { WSClientEvent, WSServerEvent, Participant } from "@listen-together/shared";
import { createRoom, getRoom, listPublicRooms, removeParticipant } from "./rooms";

const PORT = Number(process.env.WS_PORT ?? 8080);

const io = new Server({
  cors: { origin: "*" }, // TODO(tasks/02-realtime-transport.md): restrict to Apps/frontend origin before launch.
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
  const handle = (event: WSClientEvent) => {
    switch (event.type) {
      case "room:join": {
        // TODO(tasks/01-room-creation-and-join.md): validate room exists,
        // enforce login-required-to-create vs anonymous-join per spec.md.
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
        broadcastToRoom(event.roomId, {
          type: "presence:update",
          roomId: event.roomId,
          participants: Array.from(state.participants.values()),
        });
        break;
      }

      case "chat:send": {
        // TODO(tasks/04-open-text-chat.md): persist nothing beyond in-memory
        // history cap; add basic rate limiting before public launch.
        const meta = socketMeta.get(socket.id);
        if (!meta) return;
        const state = getRoom(event.roomId);
        const participant = state?.participants.get(meta.participantId);
        if (!state || !participant) return;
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
        // participants in the room; this is the core sync engine.
        break;
      }

      case "resync:request": {
        // TODO(tasks/05-youtube-sync.md): respond with current PlaybackState
        // so a reconnecting/lagging client can seek to host position.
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

  // Socket.IO dispatches by event name; map every WSClientEvent["type"] to
  // the same handler so the switch above stays the single source of truth
  // for behavior (matches the WSClientEvent union in Apps/shared).
  const eventTypes: WSClientEvent["type"][] = [
    "room:join",
    "room:leave",
    "chat:send",
    "queue:add",
    "playback:control",
    "resync:request",
  ];
  eventTypes.forEach((type) => socket.on(type, handle));

  socket.on("error", () => {
    emit(socket.id, { type: "error", message: "invalid event" });
  });

  socket.on("disconnect", () => {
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

const { websocket } = engine.handler();
Bun.serve({
  port: PORT,
  fetch: engine.handler().fetch,
  websocket,
});

console.log(`[backend] Socket.IO listening on ws://localhost:${PORT} (Bun)`);

// Exported for a future HTTP route (Apps/frontend) to read the public room list
// without going through a socket — see tasks/03-public-room-list.md.
export { listPublicRooms };
