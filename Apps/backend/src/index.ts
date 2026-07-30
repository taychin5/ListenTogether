// Listen Together — real-time room server (Phase 1: YouTube-only sync).
// Stack: Socket.IO on Bun — see Context/architecture.md §0 for why (rooms
// replace manual fan-out, built-in reconnect, official Bun engine).
// This is a scaffold, not a finished implementation. Each TODO below maps to
// a task file in /tasks (mirrored from Linear) — see AGENTS.md for how
// implementation work is picked up.

import { Server } from "socket.io";
import { Server as Engine } from "@socket.io/bun-engine";
import pino from "pino";
import {
  parseClientEvent,
  type WSClientEvent,
  type WSServerEvent,
  type Participant,
  type Platform,
  type Room,
} from "@listen-together/shared";
import { createFirebaseAuthVerifier, getBearerToken, type VerifyFirebaseIdToken } from "./auth";
import {
  addQueueItem,
  advanceQueueAfterPlaybackEnded,
  appendChatMessage,
  applyPlaybackControl,
  createRoomRecord,
  currentPlaybackState,
  getRoom,
  listPublicRooms,
  recordChatReport,
  removeParticipant,
  roomCount,
} from "./rooms";

// See Context/architecture.md §10 — structured logs, never chat content.
const log = pino({ level: process.env.LOG_LEVEL ?? "info" });

// Track which room/participant each socket belongs to for cleanup on close.
type SocketMeta = Map<string, { roomId: string; participantId: string }>;

interface RealtimeServerOptions {
  verifyFirebaseIdToken?: VerifyFirebaseIdToken;
  chatRateLimit?: Partial<ChatRateLimitOptions>;
}

type CreateRoomBody = {
  name: string;
  platform?: Platform;
  isPublic?: boolean;
};

type ChatRateLimitOptions = {
  capacity: number;
  refillEveryMs: number;
};

type ChatRateBucket = {
  tokens: number;
  updatedAtMs: number;
};

type CorsOriginPolicy = string | RegExp[];

const defaultChatRateLimit: ChatRateLimitOptions = {
  capacity: 5,
  refillEveryMs: 2_000,
};

const PROFANITY_PATTERN = /\b(asshole|bitch|damn|fuck|shit)\b/gi;

function maskProfanity(body: string) {
  return body.replace(PROFANITY_PATTERN, (match) => "*".repeat(match.length));
}

function corsOrigin(): CorsOriginPolicy {
  if (process.env.FRONTEND_ORIGIN) return process.env.FRONTEND_ORIGIN;
  if (process.env.NODE_ENV === "production") {
    throw new Error("FRONTEND_ORIGIN must be set in production");
  }
  return [/^http:\/\/localhost(?::\d+)?$/, /^http:\/\/127\.0\.0\.1(?::\d+)?$/];
}

function isAllowedOrigin(origin: string, policy: CorsOriginPolicy) {
  return typeof policy === "string" ? origin === policy : policy.some((allowed) => allowed.test(origin));
}

function payloadWithType(payload: unknown, type: WSClientEvent["type"]): unknown {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return { type };
  return { ...payload, type };
}

async function allowWebSocketOnly(req: Request) {
  const url = new URL(req.url);
  if (url.searchParams.get("transport") !== "websocket") {
    throw "websocket transport required";
  }
}

function roomCorsHeaders(req: Request) {
  const origin = req.headers.get("origin");
  const policy = corsOrigin();

  if (origin && !isAllowedOrigin(origin, policy)) {
    return null;
  }

  const allowedOrigin = origin ?? (typeof policy === "string" ? policy : undefined);
  const headers = new Headers({
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    Vary: "Origin",
  });

  if (allowedOrigin) {
    headers.set("Access-Control-Allow-Origin", allowedOrigin);
  }

  return headers;
}

function withRoomCors(req: Request, response: Response) {
  const corsHeaders = roomCorsHeaders(req);
  if (!corsHeaders) {
    return Response.json({ error: "origin not allowed" }, { status: 403 });
  }

  corsHeaders.forEach((value, key) => {
    response.headers.set(key, value);
  });
  return response;
}

function jsonError(req: Request, message: string, status = 400) {
  return withRoomCors(req, Response.json({ error: message }, { status }));
}

function parseCreateRoomBody(raw: unknown): CreateRoomBody | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const body = raw as Record<string, unknown>;
  if (typeof body.name !== "string") return null;

  const name = body.name.trim();
  if (name.length < 1 || name.length > 120) return null;

  if (body.platform !== undefined && body.platform !== "youtube" && body.platform !== "spotify") {
    return null;
  }

  if (body.isPublic !== undefined && typeof body.isPublic !== "boolean") {
    return null;
  }

  return {
    name,
    platform: body.platform as Platform | undefined,
    isPublic: body.isPublic as boolean | undefined,
  };
}

function buildJoinUrl(room: Room) {
  if (!process.env.FRONTEND_ORIGIN) return undefined;
  return new URL(`/room/${room.id}`, process.env.FRONTEND_ORIGIN).toString();
}

async function handleCreateRoom(req: Request, verifyFirebaseIdToken: VerifyFirebaseIdToken) {
  if (req.method === "OPTIONS") {
    const corsHeaders = roomCorsHeaders(req);
    if (!corsHeaders) {
      return Response.json({ error: "origin not allowed" }, { status: 403 });
    }

    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonError(req, "method not allowed", 405);
  }

  const idToken = getBearerToken(req);
  if (!idToken) {
    return jsonError(req, "missing bearer token", 401);
  }

  let auth;
  try {
    auth = await verifyFirebaseIdToken(idToken);
  } catch (err) {
    const message = err instanceof Error ? err.message : "invalid bearer token";
    const status = message.includes("credentials are not configured") ? 503 : 401;
    log.warn({ err, status }, "room create auth rejected");
    return jsonError(req, status === 503 ? message : "invalid bearer token", status);
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return jsonError(req, "invalid JSON body", 400);
  }

  const body = parseCreateRoomBody(rawBody);
  if (!body) {
    return jsonError(req, "invalid room body", 400);
  }

  const state = createRoomRecord({
    name: body.name,
    hostId: auth.uid,
    platform: body.platform,
    isPublic: body.isPublic,
  });

  log.info({ roomId: state.room.id, hostId: state.room.hostId }, "room created");
  return withRoomCors(
    req,
    Response.json(
      {
        room: state.room,
        joinUrl: buildJoinUrl(state.room),
      },
      { status: 201 },
    ),
  );
}

async function handleRooms(req: Request, verifyFirebaseIdToken: VerifyFirebaseIdToken) {
  if (req.method === "GET") {
    return withRoomCors(
      req,
      Response.json({
        rooms: listPublicRooms(),
      }),
    );
  }

  return handleCreateRoom(req, verifyFirebaseIdToken);
}

export function createRealtimeServer(options: Pick<RealtimeServerOptions, "chatRateLimit"> = {}) {
  const io = new Server();
  const engine = new Engine({
    path: "/socket.io/",
    allowRequest: allowWebSocketOnly,
    // See Context/architecture.md §9 — deployed runs must set FRONTEND_ORIGIN.
    cors: { origin: corsOrigin() },
  });
  io.bind(engine);
  const socketMeta: SocketMeta = new Map();
  const chatRateLimit: ChatRateLimitOptions = {
    ...defaultChatRateLimit,
    ...options.chatRateLimit,
  };
  const chatBuckets = new Map<string, ChatRateBucket>();

  function emit<T extends WSServerEvent>(socketId: string, event: T) {
    io.to(socketId).emit(event.type, event);
  }

  function broadcastToRoom(roomId: string, event: WSServerEvent) {
    // Room-scoped fan-out via Socket.IO's room primitive (Set membership, not
    // an O(n) scan over every connected client) — see Context/architecture.md §2.
    io.to(roomId).emit(event.type, event);
  }

  function broadcastPresence(roomId: string) {
    const state = getRoom(roomId);
    if (!state) return;

    broadcastToRoom(roomId, {
      type: "presence:update",
      roomId,
      participants: Array.from(state.participants.values()),
    });
  }

  function removeSocketParticipant(socketId: string) {
    const meta = socketMeta.get(socketId);
    if (!meta) return null;

    socketMeta.delete(socketId);
    const result = removeParticipant(meta.roomId, meta.participantId);
    chatBuckets.delete(meta.participantId);
    log.info(
      { roomId: meta.roomId, participantId: meta.participantId, roomDeleted: result.roomDeleted },
      "participant left",
    );

    if (result.roomDeleted) {
      log.info({ roomId: meta.roomId }, "room emptied");
    }

    return { meta, roomDeleted: result.roomDeleted };
  }

  function consumeChatToken(participantId: string) {
    const now = Date.now();
    const bucket = chatBuckets.get(participantId) ?? {
      tokens: chatRateLimit.capacity,
      updatedAtMs: now,
    };
    const elapsedMs = now - bucket.updatedAtMs;
    const refillTokens = Math.floor(elapsedMs / chatRateLimit.refillEveryMs);

    if (refillTokens > 0) {
      bucket.tokens = Math.min(chatRateLimit.capacity, bucket.tokens + refillTokens);
      bucket.updatedAtMs += refillTokens * chatRateLimit.refillEveryMs;
    }

    if (bucket.tokens < 1) {
      chatBuckets.set(participantId, bucket);
      return false;
    }

    bucket.tokens -= 1;
    chatBuckets.set(participantId, bucket);
    return true;
  }

  io.on("connection", (socket) => {
    log.info({ socketId: socket.id }, "socket connected");

    const handle = (event: WSClientEvent) => {
      switch (event.type) {
        case "room:join": {
          const existingMeta = removeSocketParticipant(socket.id);
          if (existingMeta) {
            socket.leave(existingMeta.meta.roomId);
            if (!existingMeta.roomDeleted) broadcastPresence(existingMeta.meta.roomId);
          }

          const state = getRoom(event.roomId);
          if (!state) {
            log.warn({ roomId: event.roomId }, "rejected join for missing room");
            emit(socket.id, { type: "error", message: "room not found" });
            return;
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
          for (const message of state.chatHistory) {
            emit(socket.id, { type: "chat:message", message });
          }
          emit(socket.id, { type: "queue:update", roomId: event.roomId, queue: state.queue });
          break;
        }

        case "chat:send": {
          const meta = socketMeta.get(socket.id);
          if (!meta || meta.roomId !== event.roomId) {
            emit(socket.id, { type: "error", message: "socket has not joined that room" });
            return;
          }
          const state = getRoom(event.roomId);
          const participant = state?.participants.get(meta.participantId);
          if (!state || !participant) return;
          if (!consumeChatToken(participant.id)) {
            log.warn(
              { roomId: event.roomId, participantId: participant.id, length: event.body.length },
              "chat rate limit exceeded",
            );
            emit(socket.id, { type: "error", message: "chat rate limit exceeded" });
            return;
          }

          const message = {
            id: crypto.randomUUID(),
            roomId: event.roomId,
            participantId: participant.id,
            displayName: participant.displayName,
            body: maskProfanity(event.body),
            sentAt: new Date().toISOString(),
          };
          appendChatMessage(event.roomId, message);
          // Log metadata only — never the message body (§10).
          log.info(
            { roomId: event.roomId, participantId: participant.id, length: event.body.length },
            "chat message sent",
          );
          broadcastToRoom(event.roomId, {
            type: "chat:message",
            message,
          });
          break;
        }

        case "chat:report": {
          const meta = socketMeta.get(socket.id);
          if (!meta || meta.roomId !== event.roomId) {
            emit(socket.id, { type: "error", message: "socket has not joined that room" });
            return;
          }

          const state = getRoom(event.roomId);
          const participant = state?.participants.get(meta.participantId);
          if (!state || !participant) {
            emit(socket.id, { type: "error", message: "room not found" });
            return;
          }

          const report = recordChatReport(event.roomId, {
            messageId: event.messageId,
            reportedByParticipantId: participant.id,
          });
          if (!report) {
            emit(socket.id, { type: "error", message: "room not found" });
            return;
          }

          log.info(
            { roomId: event.roomId, participantId: participant.id, messageId: event.messageId },
            "chat message reported",
          );
          emit(socket.id, { type: "chat:report:recorded", report });
          break;
        }

        case "queue:add": {
          const meta = socketMeta.get(socket.id);
          if (!meta || meta.roomId !== event.roomId) {
            emit(socket.id, { type: "error", message: "socket has not joined that room" });
            return;
          }

          const state = getRoom(event.roomId);
          const participant = state?.participants.get(meta.participantId);
          if (!state || !participant) {
            emit(socket.id, { type: "error", message: "room not found" });
            return;
          }

          const update = addQueueItem(event.roomId, participant.id, event.item);
          if (!update) {
            emit(socket.id, { type: "error", message: "room not found" });
            return;
          }

          log.info(
            {
              roomId: event.roomId,
              participantId: participant.id,
              platform: event.item.platform,
              externalIdLength: event.item.externalId.length,
              titleLength: event.item.title.length,
            },
            "queue item added",
          );
          broadcastToRoom(event.roomId, {
            type: "queue:update",
            roomId: event.roomId,
            queue: update.queue,
          });
          if (update.playback) {
            broadcastToRoom(event.roomId, { type: "playback:update", state: update.playback });
          }
          break;
        }

        case "playback:ended": {
          const meta = socketMeta.get(socket.id);
          if (!meta || meta.roomId !== event.roomId) {
            emit(socket.id, { type: "error", message: "socket has not joined that room" });
            return;
          }

          const state = getRoom(event.roomId);
          const participant = state?.participants.get(meta.participantId);
          if (!state || !participant) {
            emit(socket.id, { type: "error", message: "room not found" });
            return;
          }

          const update = advanceQueueAfterPlaybackEnded(event.roomId, event.queueItemId);
          if (!update) {
            emit(socket.id, { type: "error", message: "no current item to advance" });
            return;
          }
          if (!update.advanced) {
            log.info(
              { roomId: event.roomId, participantId: participant.id, queueItemIdLength: event.queueItemId.length },
              "ignored stale playback ended event",
            );
            return;
          }

          log.info({ roomId: event.roomId, participantId: participant.id }, "playback ended; queue advanced");
          broadcastToRoom(event.roomId, {
            type: "queue:update",
            roomId: event.roomId,
            queue: update.queue,
          });
          broadcastToRoom(event.roomId, { type: "playback:update", state: update.playback });
          break;
        }

        case "playback:control": {
          const meta = socketMeta.get(socket.id);
          if (!meta || meta.roomId !== event.roomId) {
            emit(socket.id, { type: "error", message: "socket has not joined that room" });
            return;
          }

          const state = getRoom(event.roomId);
          const participant = state?.participants.get(meta.participantId);
          if (!state || !participant) {
            emit(socket.id, { type: "error", message: "room not found" });
            return;
          }
          if (!participant.isHost) {
            log.warn(
              { roomId: event.roomId, participantId: participant.id, action: event.action },
              "rejected non-host playback control",
            );
            emit(socket.id, { type: "error", message: "only the host can control playback" });
            return;
          }
          if (event.action === "seek" && event.positionMs === undefined) {
            emit(socket.id, { type: "error", message: "seek requires positionMs" });
            return;
          }

          const playback = applyPlaybackControl(event.roomId, event);
          if (!playback) {
            emit(socket.id, { type: "error", message: "room not found" });
            return;
          }

          log.info(
            { roomId: event.roomId, participantId: participant.id, action: event.action },
            "playback control applied",
          );
          broadcastToRoom(event.roomId, { type: "playback:update", state: playback });
          break;
        }

        case "resync:request": {
          const meta = socketMeta.get(socket.id);
          if (!meta || meta.roomId !== event.roomId) {
            emit(socket.id, { type: "error", message: "socket has not joined that room" });
            return;
          }

          const playback = currentPlaybackState(event.roomId);
          if (!playback) {
            emit(socket.id, { type: "error", message: "room not found" });
            return;
          }

          log.info({ roomId: event.roomId, participantId: meta.participantId }, "playback resync requested");
          emit(socket.id, { type: "playback:update", state: playback });
          break;
        }

        case "room:leave": {
          const removed = removeSocketParticipant(socket.id);
          if (removed) {
            socket.leave(removed.meta.roomId);
            if (!removed.roomDeleted) broadcastPresence(removed.meta.roomId);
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
      "chat:report",
      "queue:add",
      "playback:ended",
      "playback:control",
      "resync:request",
    ];
    eventTypes.forEach((type) => {
      socket.on(type, (payload: unknown) => {
        try {
          const event = parseClientEvent(payloadWithType(payload, type));
          if (!event) {
            log.warn({ socketId: socket.id, type }, "rejected invalid event payload");
            emit(socket.id, { type: "error", message: `invalid payload for ${type}` });
            return;
          }
          handle(event);
        } catch (err) {
          log.warn({ socketId: socket.id, type, err }, "failed to process event payload");
          emit(socket.id, { type: "error", message: `invalid payload for ${type}` });
        }
      });
    });

    socket.on("error", (err) => {
      log.error({ socketId: socket.id, err }, "socket error");
      emit(socket.id, { type: "error", message: "invalid event" });
    });

    socket.on("disconnect", () => {
      log.info({ socketId: socket.id }, "socket disconnected");
      const removed = removeSocketParticipant(socket.id);
      if (!removed || removed.roomDeleted) return;

      broadcastPresence(removed.meta.roomId);
    });
  });

  return { io, engine };
}

export function startRealtimeServer(
  port = Number(process.env.WS_PORT ?? 8080),
  options: RealtimeServerOptions = {},
) {
  const { io, engine } = createRealtimeServer(options);
  const { fetch: engineFetch, websocket } = engine.handler();
  const verifyFirebaseIdToken = options.verifyFirebaseIdToken ?? createFirebaseAuthVerifier();

  const server = Bun.serve({
    port,
    websocket,
    // §10 — liveness probe for Fly.io/Railway, separate from the Socket.IO
    // path. Anything not /healthz falls through to the Socket.IO engine.
    async fetch(req, server) {
      const url = new URL(req.url);
      if (url.pathname === "/healthz") {
        return Response.json({ status: "ok", rooms: roomCount() });
      }
      if (url.pathname === "/rooms") {
        return handleRooms(req, verifyFirebaseIdToken);
      }
      return engineFetch(req, server);
    },
  });

  log.info({ port: server.port }, "backend listening (Socket.IO on Bun)");

  return {
    io,
    server,
    url: `http://localhost:${server.port}`,
    stop() {
      io.close();
      server.stop(true);
    },
  };
}

if (import.meta.main) {
  startRealtimeServer();
}

// Exported for a future HTTP route (Apps/frontend) to read the public room list
// without going through a socket — see tasks/03-public-room-list.md.
export { listPublicRooms };
