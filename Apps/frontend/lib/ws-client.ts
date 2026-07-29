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
  "queue:update",
  "playback:update",
  "error",
];

export function connectToRoom(
  url: string,
  onEvent: (event: WSServerEvent) => void,
): { send: (event: WSClientEvent) => void; close: () => void } {
  const socket: Socket = io(url, {
    reconnection: true,
    reconnectionDelay: 500,
    reconnectionDelayMax: 5000,
  });

  EVENT_TYPES.forEach((type) => {
    socket.on(type, (event: WSServerEvent) => onEvent(event));
  });

  return {
    send: (event) => socket.emit(event.type, event),
    close: () => socket.close(),
  };
}
