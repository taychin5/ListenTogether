// Thin WebSocket client wrapper — connects to apps/ws-server.
// TODO(tasks/02-realtime-transport.md): add reconnect/backoff and expose a
// React hook (useRoomSocket) once chat/queue/playback UI needs it.

import type { WSClientEvent, WSServerEvent } from "@listen-together/shared";

export function connectToRoom(
  wsUrl: string,
  onEvent: (event: WSServerEvent) => void,
): { send: (event: WSClientEvent) => void; close: () => void } {
  const socket = new WebSocket(wsUrl);

  socket.addEventListener("message", (msg) => {
    onEvent(JSON.parse(msg.data));
  });

  return {
    send: (event) => socket.send(JSON.stringify(event)),
    close: () => socket.close(),
  };
}
