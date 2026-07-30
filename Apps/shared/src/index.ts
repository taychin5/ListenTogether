// Shared types between Apps/frontend and Apps/backend.
// Source of truth for room/session domain model — see Context/spec.md.
// Phase 1 (MVP) only needs: Room, Participant, ChatMessage, QueueItem, and the
// WSClientEvent/WSServerEvent union. Spotify-specific fields are stubbed for Phase 2.

export type Platform = "youtube" | "spotify";

export interface Room {
  id: string;
  name: string;
  hostId: string;
  platform: Platform;
  isPublic: boolean; // see spec.md Open Question: private/unlisted room toggle
  createdAt: string; // ISO timestamp
}

export interface Participant {
  id: string;
  displayName: string;
  roomId: string;
  isHost: boolean;
  canTalk: boolean; // Phase 3: voice permission gate, defaults to false for everyone but host
  connectedAt: string;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  participantId: string;
  displayName: string;
  body: string;
  sentAt: string;
}

export interface ChatReport {
  id: string;
  roomId: string;
  messageId: string;
  reportedByParticipantId: string;
  createdAt: string;
}

export interface QueueItem {
  id: string;
  roomId: string;
  platform: Platform;
  externalId: string; // YouTube video ID or Spotify track URI
  title: string;
  addedByParticipantId: string;
  addedAt: string;
}

export interface PlaybackState {
  roomId: string;
  currentQueueItemId: string | null;
  positionMs: number;
  isPlaying: boolean;
  updatedAt: string;
}

// ---- WebSocket protocol ----
// Every message has a `type` discriminant. Client -> server events are commands;
// server -> client events are state broadcasts. Keep this list in sync with
// tasks/ files that implement each event — do not add events without a task.

export type WSClientEvent =
  | { type: "room:join"; roomId: string; displayName: string }
  | { type: "room:leave"; roomId: string }
  | { type: "chat:send"; roomId: string; body: string }
  | { type: "chat:report"; roomId: string; messageId: string }
  | {
      type: "queue:add";
      roomId: string;
      item: Pick<QueueItem, "platform" | "externalId" | "title">;
    }
  | { type: "playback:ended"; roomId: string; queueItemId: string }
  | { type: "playback:control"; roomId: string; action: "play" | "pause" | "seek"; positionMs?: number }
  | { type: "resync:request"; roomId: string };

export type WSServerEvent =
  | { type: "presence:update"; roomId: string; participants: Participant[] }
  | { type: "chat:message"; message: ChatMessage }
  | { type: "chat:report:recorded"; report: ChatReport }
  | { type: "queue:update"; roomId: string; queue: QueueItem[] }
  | { type: "playback:update"; state: PlaybackState }
  | { type: "error"; message: string };

// Runtime validation for the above — see Context/architecture.md §9 and
// ./validation.ts. Re-exported here so consumers only need one import path.
export { wsClientEventSchema, parseClientEvent } from "./validation";
