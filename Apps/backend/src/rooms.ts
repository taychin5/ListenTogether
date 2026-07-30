// In-memory room store for local dev / Phase 1.
// NOTE: This is intentionally not durable. Room list requirement (spec.md P0
// "Public room list") will need a real store (Redis or Postgres) once we run
// more than one server process — see tasks/03-public-room-list.md.

import type { Room, Participant, ChatMessage, ChatReport, QueueItem, PlaybackState } from "@listen-together/shared";
import type { Platform } from "@listen-together/shared";

export const CHAT_HISTORY_LIMIT = 50;

export type PublicRoomSummary = Room & {
  participantCount: number;
};

interface RoomState {
  room: Room;
  participants: Map<string, Participant>;
  queue: QueueItem[];
  playback: PlaybackState;
  chatHistory: ChatMessage[]; // capped, in-memory only — no persistence of content per spec non-goals
  chatReports: ChatReport[]; // metadata-only moderation reports; never copy message bodies
}

const rooms = new Map<string, RoomState>();

function advancePlaybackPosition(state: PlaybackState, now = new Date()): number {
  if (!state.isPlaying) return state.positionMs;

  const updatedAtMs = Date.parse(state.updatedAt);
  if (Number.isNaN(updatedAtMs)) return state.positionMs;

  return state.positionMs + Math.max(0, now.getTime() - updatedAtMs);
}

export function createRoom(room: Room): RoomState {
  const state: RoomState = {
    room,
    participants: new Map(),
    queue: [],
    playback: {
      roomId: room.id,
      currentQueueItemId: null,
      positionMs: 0,
      isPlaying: false,
      updatedAt: new Date().toISOString(),
    },
    chatHistory: [],
    chatReports: [],
  };
  rooms.set(room.id, state);
  return state;
}

export function recordChatReport(
  roomId: string,
  input: { messageId: string; reportedByParticipantId: string },
  now = new Date(),
): ChatReport | undefined {
  const state = rooms.get(roomId);
  if (!state) return undefined;

  const report: ChatReport = {
    id: crypto.randomUUID(),
    roomId,
    messageId: input.messageId,
    reportedByParticipantId: input.reportedByParticipantId,
    createdAt: now.toISOString(),
  };
  state.chatReports.push(report);
  return report;
}

export function createRoomRecord(input: {
  name: string;
  hostId: string;
  platform?: Platform;
  isPublic?: boolean;
}): RoomState {
  let id = crypto.randomUUID();
  while (rooms.has(id)) {
    id = crypto.randomUUID();
  }

  return createRoom({
    id,
    name: input.name,
    hostId: input.hostId,
    platform: input.platform ?? "youtube",
    isPublic: input.isPublic ?? true,
    createdAt: new Date().toISOString(),
  });
}

export function getRoom(roomId: string): RoomState | undefined {
  return rooms.get(roomId);
}

export function appendChatMessage(roomId: string, message: ChatMessage): ChatMessage[] | undefined {
  const state = rooms.get(roomId);
  if (!state) return undefined;

  state.chatHistory.push(message);
  if (state.chatHistory.length > CHAT_HISTORY_LIMIT) {
    state.chatHistory.splice(0, state.chatHistory.length - CHAT_HISTORY_LIMIT);
  }

  return state.chatHistory;
}

export function addQueueItem(
  roomId: string,
  participantId: string,
  item: Pick<QueueItem, "platform" | "externalId" | "title">,
  now = new Date(),
): { queue: QueueItem[]; playback?: PlaybackState } | undefined {
  const state = rooms.get(roomId);
  if (!state) return undefined;

  const queueItem: QueueItem = {
    id: crypto.randomUUID(),
    roomId,
    platform: item.platform,
    externalId: item.externalId,
    title: item.title,
    addedByParticipantId: participantId,
    addedAt: now.toISOString(),
  };

  state.queue.push(queueItem);

  if (!state.playback.currentQueueItemId) {
    state.playback = {
      roomId,
      currentQueueItemId: queueItem.id,
      positionMs: 0,
      isPlaying: false,
      updatedAt: now.toISOString(),
    };

    return { queue: [...state.queue], playback: state.playback };
  }

  return { queue: [...state.queue] };
}

export function advanceQueueAfterPlaybackEnded(
  roomId: string,
  queueItemId: string,
  now = new Date(),
): { queue: QueueItem[]; playback: PlaybackState; advanced: true } | { advanced: false } | undefined {
  const state = rooms.get(roomId);
  if (!state || !state.playback.currentQueueItemId) return undefined;
  if (state.playback.currentQueueItemId !== queueItemId) return { advanced: false };

  state.queue = state.queue.filter((item) => item.id !== state.playback.currentQueueItemId);
  const nextItem = state.queue[0];
  state.playback = {
    roomId,
    currentQueueItemId: nextItem?.id ?? null,
    positionMs: 0,
    isPlaying: Boolean(nextItem),
    updatedAt: now.toISOString(),
  };

  return { queue: [...state.queue], playback: state.playback, advanced: true };
}

export function currentPlaybackState(roomId: string, now = new Date()): PlaybackState | undefined {
  const state = rooms.get(roomId);
  if (!state) return undefined;

  return {
    ...state.playback,
    positionMs: advancePlaybackPosition(state.playback, now),
    updatedAt: now.toISOString(),
  };
}

export function applyPlaybackControl(
  roomId: string,
  control: { action: "play" | "pause" | "seek"; positionMs?: number },
  now = new Date(),
): PlaybackState | undefined {
  const state = rooms.get(roomId);
  if (!state) return undefined;

  const currentPositionMs = control.positionMs ?? advancePlaybackPosition(state.playback, now);
  const nextPlayback: PlaybackState = {
    ...state.playback,
    positionMs: currentPositionMs,
    isPlaying:
      control.action === "play" ? true : control.action === "pause" ? false : state.playback.isPlaying,
    updatedAt: now.toISOString(),
  };

  state.playback = nextPlayback;
  return nextPlayback;
}

export function listPublicRooms(): PublicRoomSummary[] {
  return Array.from(rooms.values())
    .filter((state) => state.room.isPublic)
    .map((state) => ({
      ...state.room,
      participantCount: state.participants.size,
    }));
}

export function removeParticipant(
  roomId: string,
  participantId: string,
): { roomDeleted: boolean; participantRemoved: boolean } {
  const state = rooms.get(roomId);
  if (!state) return { roomDeleted: false, participantRemoved: false };

  const participantRemoved = state.participants.delete(participantId);
  if (state.participants.size === 0) {
    rooms.delete(roomId);
    return { roomDeleted: true, participantRemoved };
  }

  return { roomDeleted: false, participantRemoved };
}

// Used by the /healthz liveness route — see Context/architecture.md §10.
export function roomCount(): number {
  return rooms.size;
}

export function clearRoomsForTest(): void {
  rooms.clear();
}
