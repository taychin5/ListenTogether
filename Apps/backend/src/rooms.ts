// In-memory room store for local dev / Phase 1.
// NOTE: This is intentionally not durable. Room list requirement (spec.md P0
// "Public room list") will need a real store (Redis or Postgres) once we run
// more than one server process — see tasks/03-public-room-list.md.

import type { Room, Participant, ChatMessage, QueueItem, PlaybackState } from "@listen-together/shared";

interface RoomState {
  room: Room;
  participants: Map<string, Participant>;
  queue: QueueItem[];
  playback: PlaybackState;
  chatHistory: ChatMessage[]; // capped, in-memory only — no persistence of content per spec non-goals
}

const rooms = new Map<string, RoomState>();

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
  };
  rooms.set(room.id, state);
  return state;
}

export function getRoom(roomId: string): RoomState | undefined {
  return rooms.get(roomId);
}

export function listPublicRooms(): Room[] {
  return Array.from(rooms.values())
    .map((r) => r.room)
    .filter((r) => r.isPublic);
}

export function removeParticipant(roomId: string, participantId: string): void {
  rooms.get(roomId)?.participants.delete(participantId);
}

// Used by the /healthz liveness route — see Context/architecture.md §10.
export function roomCount(): number {
  return rooms.size;
}
