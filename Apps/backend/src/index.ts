// Listen Together — WebSocket room server (Phase 1: YouTube-only sync).
// This is a scaffold, not a finished implementation. Each TODO below maps to
// a task file in /tasks — see AGENTS.md for how implementation work is picked up.

import { WebSocketServer, WebSocket } from "ws";
import type { WSClientEvent, WSServerEvent, Participant } from "@listen-together/shared";
import { createRoom, getRoom, listPublicRooms, removeParticipant } from "./rooms";

const PORT = Number(process.env.WS_PORT ?? 8080);
const wss = new WebSocketServer({ port: PORT });

// Track which room/participant each socket belongs to for cleanup on close.
const socketMeta = new WeakMap<WebSocket, { roomId: string; participantId: string }>();

function send(ws: WebSocket, event: WSServerEvent) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(event));
}

function broadcast(roomId: string, event: WSServerEvent) {
  const state = getRoom(roomId);
  if (!state) return;
  // TODO(tasks/02-realtime-transport.md): replace O(n) fan-out with per-room
  // subscriber set instead of iterating all clients once >1 room exists at scale.
  wss.clients.forEach((client) => {
    const meta = socketMeta.get(client);
    if (meta?.roomId === roomId) send(client, event);
  });
}

wss.on("connection", (ws) => {
  ws.on("message", (raw) => {
    let event: WSClientEvent;
    try {
      event = JSON.parse(raw.toString());
    } catch {
      send(ws, { type: "error", message: "invalid json" });
      return;
    }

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
        socketMeta.set(ws, { roomId: event.roomId, participantId: participant.id });
        broadcast(event.roomId, {
          type: "presence:update",
          roomId: event.roomId,
          participants: Array.from(state.participants.values()),
        });
        break;
      }

      case "chat:send": {
        // TODO(tasks/04-open-text-chat.md): persist nothing beyond in-memory
        // history cap; add basic rate limiting before public launch.
        const meta = socketMeta.get(ws);
        if (!meta) return;
        const state = getRoom(event.roomId);
        const participant = state?.participants.get(meta.participantId);
        if (!state || !participant) return;
        broadcast(event.roomId, {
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
        const meta = socketMeta.get(ws);
        if (meta) removeParticipant(meta.roomId, meta.participantId);
        break;
      }
    }
  });

  ws.on("close", () => {
    const meta = socketMeta.get(ws);
    if (!meta) return;
    removeParticipant(meta.roomId, meta.participantId);
    const state = getRoom(meta.roomId);
    if (state) {
      broadcast(meta.roomId, {
        type: "presence:update",
        roomId: meta.roomId,
        participants: Array.from(state.participants.values()),
      });
    }
  });
});

console.log(`[ws-server] listening on ws://localhost:${PORT}`);

// Exported for a future HTTP route (Apps/frontend) to read the public room list
// without going through a socket — see tasks/03-public-room-list.md.
export { listPublicRooms };
