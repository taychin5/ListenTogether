import type { Platform, Room } from "@listen-together/shared";

interface CreateRoomResponse {
  room: Room;
  joinUrl?: string;
}

export interface PublicRoomSummary extends Room {
  participantCount: number;
}

interface ListRoomsResponse {
  rooms: PublicRoomSummary[];
}

function apiBaseUrl() {
  const explicitUrl = process.env.NEXT_PUBLIC_API_URL;
  if (explicitUrl) return explicitUrl.replace(/\/$/, "");

  const wsUrl = process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:8080";
  return wsUrl.replace(/^ws:/, "http:").replace(/^wss:/, "https:").replace(/\/$/, "");
}

export async function createRoom(input: {
  name: string;
  idToken: string;
  isPublic?: boolean;
  platform?: Platform;
}): Promise<CreateRoomResponse> {
  const response = await fetch(`${apiBaseUrl()}/rooms`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${input.idToken}`,
    },
    body: JSON.stringify({
      name: input.name,
      isPublic: input.isPublic ?? true,
      platform: input.platform ?? "youtube",
    }),
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || `Room creation failed with ${response.status}`);
  }

  return (await response.json()) as CreateRoomResponse;
}

export async function listPublicRooms(): Promise<PublicRoomSummary[]> {
  const response = await fetch(`${apiBaseUrl()}/rooms`, {
    method: "GET",
    cache: "no-store",
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || `Room list failed with ${response.status}`);
  }

  const payload = (await response.json()) as ListRoomsResponse;
  return payload.rooms.filter((room) => room.isPublic);
}
