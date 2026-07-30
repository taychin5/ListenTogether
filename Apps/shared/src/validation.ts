// Runtime validation for the WS protocol — see Context/architecture.md §9
// "Validate at the WS boundary — types are not runtime safety."
//
// WSClientEvent (index.ts) is a compile-time-only contract; it disappears
// the moment a message is JSON.parse'd. These Zod schemas are the runtime
// check that a message actually matches its claimed `type` before
// Apps/backend acts on it. Keep this file's shapes in sync with the
// WSClientEvent union by hand — Zod schemas aren't derived from the TS
// types (and shouldn't drift from them silently; a mismatch here is a bug).

import { z } from "zod";
import type { WSClientEvent } from "./index";

const roomIdField = z.string().min(1).max(128);

const queueItemInput = z
  .object({
    platform: z.enum(["youtube", "spotify"]),
    externalId: z.string().min(1).max(256),
    title: z.string().min(1).max(500),
  })
  .strict();

export const wsClientEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("room:join"),
    roomId: roomIdField,
    displayName: z.string().min(1).max(64),
  }),
  z.object({
    type: z.literal("room:leave"),
    roomId: roomIdField,
  }),
  z.object({
    type: z.literal("chat:send"),
    roomId: roomIdField,
    body: z.string().min(1).max(2000), // hard cap — pairs with the rate limit in §9
  }),
  z
    .object({
      type: z.literal("chat:report"),
      roomId: roomIdField,
      messageId: z.string().min(1).max(128),
    })
    .strict(),
  z.object({
    type: z.literal("queue:add"),
    roomId: roomIdField,
    item: queueItemInput,
  }),
  z.object({
    type: z.literal("playback:ended"),
    roomId: roomIdField,
    queueItemId: z.string().min(1).max(128),
  }),
  z.object({
    type: z.literal("playback:control"),
    roomId: roomIdField,
    action: z.enum(["play", "pause", "seek"]),
    positionMs: z.number().nonnegative().optional(),
  }),
  z.object({
    type: z.literal("resync:request"),
    roomId: roomIdField,
  }),
]);

/**
 * Validates an unknown payload against the WSClientEvent protocol.
 * Returns the typed event on success, or null on failure — callers should
 * respond with a WSServerEvent `{type: "error"}` and drop the message, not
 * throw or proceed with unchecked data (see Context/architecture.md §9).
 */
export function parseClientEvent(raw: unknown): WSClientEvent | null {
  const result = wsClientEventSchema.safeParse(raw);
  return result.success ? (result.data as WSClientEvent) : null;
}
