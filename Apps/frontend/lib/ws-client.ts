// Socket.IO client wrapper — connects to Apps/backend.
// See Context/architecture.md §0 for why Socket.IO over raw WebSocket:
// reconnect/backoff (task 02's acceptance criteria) is built in here instead
// of hand-rolled, and room-scoped delivery is server-side (io.to(roomId)).
// TODO(tasks/02-realtime-transport.md): expose a React hook (useRoomSocket)
// once chat/queue/playback UI needs to consume this.

import { io, type Socket } from "socket.io-client";
import type { WSClientEvent, WSServerEvent } from "@listen-together/shared";

const EVENT_TYPES: WSServerEvent["type"][] = [
  "presence:update",
  "chat:message",
  "chat:report:recorded",
  "queue:update",
  "playback:update",
  "error",
];

export function connectToRoom(
  url: string,
  onEvent: (event: WSServerEvent) => void,
): { send: (event: WSClientEvent) => void; close: () => void } {
  let lastJoinEvent: Extract<WSClientEvent, { type: "room:join" }> | null = null;
  let joinSentForSocketId: string | undefined;
  const socket: Socket = io(url, {
    transports: ["websocket"],
    reconnection: true,
    reconnectionDelay: 500,
    reconnectionDelayMax: 5000,
  });

  socket.on("connect", () => {
    if (!lastJoinEvent || joinSentForSocketId === socket.id) return;
    socket.emit(lastJoinEvent.type, lastJoinEvent);
    joinSentForSocketId = socket.id;
  });

  socket.on("disconnect", () => {
    joinSentForSocketId = undefined;
  });

  EVENT_TYPES.forEach((type) => {
    socket.on(type, (event: WSServerEvent) => onEvent(event));
  });

  return {
    send: (event) => {
      if (event.type === "room:join") {
        lastJoinEvent = event;
        if (!socket.connected) return;
        joinSentForSocketId = socket.id;
      }
      socket.emit(event.type, event);
    },
    close: () => socket.close(),
  };
}
