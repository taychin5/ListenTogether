import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { io as connect, type Socket } from "socket.io-client";
import type { Room, WSServerEvent } from "@listen-together/shared";
import { clearRoomsForTest } from "./rooms";
import { startRealtimeServer } from "./index";

let runningServer: ReturnType<typeof startRealtimeServer>;

function waitForEvent<T extends WSServerEvent["type"]>(
  socket: Socket,
  type: T,
): Promise<Extract<WSServerEvent, { type: T }>> {
  return new Promise((resolve) => {
    socket.once(type, (event: Extract<WSServerEvent, { type: T }>) => resolve(event));
  });
}

function waitForNoEvent<T extends WSServerEvent["type"]>(
  socket: Socket,
  type: T,
  ms = 100,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    socket.once(type, (event: Extract<WSServerEvent, { type: T }>) => {
      clearTimeout(timer);
      reject(new Error(`unexpected ${type}: ${JSON.stringify(event)}`));
    });
  });
}

function waitForEvents<T extends WSServerEvent["type"]>(
  socket: Socket,
  type: T,
  count: number,
): Promise<Array<Extract<WSServerEvent, { type: T }>>> {
  return new Promise((resolve) => {
    const events: Array<Extract<WSServerEvent, { type: T }>> = [];
    socket.on(type, (event: Extract<WSServerEvent, { type: T }>) => {
      events.push(event);
      if (events.length === count) {
        socket.off(type);
        resolve(events);
      }
    });
  });
}

function connectClient(): Socket {
  return connect(runningServer.url, {
    transports: ["websocket"],
    reconnection: false,
    forceNew: true,
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function createRoom(body: Record<string, unknown> = { name: "Test Room" }): Promise<Room> {
  const response = await fetch(`${runningServer.url}/rooms`, {
    method: "POST",
    headers: {
      authorization: "Bearer valid-token",
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
  expect(response.status).toBe(201);
  const payload = (await response.json()) as { room: Room };
  return payload.room;
}

async function listRooms(): Promise<Array<Room & { participantCount: number }>> {
  const response = await fetch(`${runningServer.url}/rooms`);
  expect(response.status).toBe(200);
  const payload = (await response.json()) as { rooms: Array<Room & { participantCount: number }> };
  return payload.rooms;
}

async function joinRoom(socket: Socket, roomId: string, displayName: string) {
  const presence = waitForEvent(socket, "presence:update");
  const queue = waitForEvent(socket, "queue:update");
  socket.emit("room:join", {
    type: "room:join",
    roomId,
    displayName,
  });
  const [presenceEvent, queueEvent] = await Promise.all([presence, queue]);
  return { presenceEvent, queueEvent };
}

describe("realtime transport", () => {
  beforeEach(() => {
    clearRoomsForTest();
    process.env.FRONTEND_ORIGIN = "http://localhost:3000";
    runningServer = startRealtimeServer(0, {
      verifyFirebaseIdToken: async (idToken) => {
        if (idToken !== "valid-token") throw new Error("invalid token");
        return { uid: "firebase-host-123" };
      },
    });
  });

  afterEach(() => {
    runningServer.stop();
    clearRoomsForTest();
    delete process.env.FRONTEND_ORIGIN;
  });

  test("scopes room broadcasts so room A never receives room B chat events", async () => {
    const roomA = await createRoom({ name: "Room A" });
    const roomB = await createRoom({ name: "Room B" });
    const roomAClient = connectClient();
    const roomBClient = connectClient();

    await Promise.all([
      new Promise<void>((resolve) => roomAClient.once("connect", resolve)),
      new Promise<void>((resolve) => roomBClient.once("connect", resolve)),
    ]);

    roomAClient.emit("room:join", {
      type: "room:join",
      roomId: roomA.id,
      displayName: "Alice",
    });
    roomBClient.emit("room:join", {
      type: "room:join",
      roomId: roomB.id,
      displayName: "Bob",
    });
    await Promise.all([
      waitForEvent(roomAClient, "presence:update"),
      waitForEvent(roomBClient, "presence:update"),
    ]);

    const roomBChat = waitForEvent(roomBClient, "chat:message");
    const roomANoChat = waitForNoEvent(roomAClient, "chat:message");

    roomBClient.emit("chat:send", {
      type: "chat:send",
      roomId: roomB.id,
      body: "hello from b",
    });

    await expect(roomBChat).resolves.toMatchObject({
      type: "chat:message",
      message: { roomId: roomB.id, body: "hello from b" },
    });
    await expect(roomANoChat).resolves.toBeUndefined();

    roomAClient.close();
    roomBClient.close();
  });

  test("broadcasts chat messages to other participants in the same room", async () => {
    const room = await createRoom({ name: "Chat Room" });
    const sender = connectClient();
    const receiver = connectClient();

    await Promise.all([
      new Promise<void>((resolve) => sender.once("connect", resolve)),
      new Promise<void>((resolve) => receiver.once("connect", resolve)),
    ]);

    sender.emit("room:join", {
      type: "room:join",
      roomId: room.id,
      displayName: "Sender",
    });
    await waitForEvent(sender, "presence:update");

    receiver.emit("room:join", {
      type: "room:join",
      roomId: room.id,
      displayName: "Receiver",
    });
    await waitForEvent(receiver, "presence:update");

    const receivedChat = waitForEvent(receiver, "chat:message");
    sender.emit("chat:send", {
      type: "chat:send",
      roomId: room.id,
      body: "same-room hello",
    });

    await expect(receivedChat).resolves.toMatchObject({
      type: "chat:message",
      message: {
        roomId: room.id,
        displayName: "Sender",
        body: "same-room hello",
      },
    });

    sender.close();
    receiver.close();
  });

  test("masks profanity before chat broadcast and history replay", async () => {
    const room = await createRoom({ name: "Filtered Chat Room" });
    const sender = connectClient();
    const receiver = connectClient();

    await Promise.all([
      new Promise<void>((resolve) => sender.once("connect", resolve)),
      new Promise<void>((resolve) => receiver.once("connect", resolve)),
    ]);

    await joinRoom(sender, room.id, "Sender");
    await joinRoom(receiver, room.id, "Receiver");

    const senderChat = waitForEvent(sender, "chat:message");
    const receiverChat = waitForEvent(receiver, "chat:message");
    sender.emit("chat:send", {
      type: "chat:send",
      roomId: room.id,
      body: "This shit is damn catchy",
    });

    await expect(senderChat).resolves.toMatchObject({
      type: "chat:message",
      message: { roomId: room.id, body: "This **** is **** catchy" },
    });
    const broadcast = await receiverChat;
    expect(broadcast.message.body).toBe("This **** is **** catchy");

    const lateClient = connectClient();
    await new Promise<void>((resolve) => lateClient.once("connect", resolve));
    const replayedMessage = waitForEvent(lateClient, "chat:message");
    lateClient.emit("room:join", {
      type: "room:join",
      roomId: room.id,
      displayName: "Late",
    });

    await expect(replayedMessage).resolves.toMatchObject({
      type: "chat:message",
      message: { id: broadcast.message.id, body: "This **** is **** catchy" },
    });

    sender.close();
    receiver.close();
    lateClient.close();
  });

  test("records and acknowledges chat reports from non-host participants", async () => {
    const room = await createRoom({ name: "Report Room" });
    const host = connectClient();
    const participant = connectClient();

    await Promise.all([
      new Promise<void>((resolve) => host.once("connect", resolve)),
      new Promise<void>((resolve) => participant.once("connect", resolve)),
    ]);

    await joinRoom(host, room.id, "Host");
    await joinRoom(participant, room.id, "Participant");

    const chat = waitForEvent(host, "chat:message");
    host.emit("chat:send", {
      type: "chat:send",
      roomId: room.id,
      body: "please review this",
    });
    const message = (await chat).message;

    const reportAck = waitForEvent(participant, "chat:report:recorded");
    participant.emit("chat:report", {
      type: "chat:report",
      roomId: room.id,
      messageId: message.id,
    });

    const report = (await reportAck).report;
    expect(report).toMatchObject({
      roomId: room.id,
      messageId: message.id,
    });
    expect(report.id).toBeString();
    expect(report.reportedByParticipantId).not.toBe(message.participantId);
    expect(Date.parse(report.createdAt)).not.toBeNaN();
    expect(report).not.toHaveProperty("body");

    host.close();
    participant.close();
  });

  test("rejects chat reports from sockets that have not joined the room", async () => {
    const room = await createRoom({ name: "Unjoined Report Room" });
    const client = connectClient();
    await new Promise<void>((resolve) => client.once("connect", resolve));

    const errorEvent = waitForEvent(client, "error");
    const noReportAck = waitForNoEvent(client, "chat:report:recorded");
    client.emit("chat:report", {
      type: "chat:report",
      roomId: room.id,
      messageId: "message-id",
    });

    await expect(errorEvent).resolves.toMatchObject({
      type: "error",
      message: "socket has not joined that room",
    });
    await expect(noReportAck).resolves.toBeUndefined();

    client.close();
  });

  test("rejects invalid chat report payloads through shared validation", async () => {
    const room = await createRoom({ name: "Report Validation Room" });
    const client = connectClient();
    await new Promise<void>((resolve) => client.once("connect", resolve));
    await joinRoom(client, room.id, "Reporter");

    const errorEvent = waitForEvent(client, "error");
    const noReportAck = waitForNoEvent(client, "chat:report:recorded");
    client.emit("chat:report", {
      type: "chat:report",
      roomId: room.id,
      messageId: "",
    });

    await expect(errorEvent).resolves.toMatchObject({
      type: "error",
      message: "invalid payload for chat:report",
    });
    await expect(noReportAck).resolves.toBeUndefined();

    client.close();
  });

  test("replays capped chat history to late joiners", async () => {
    runningServer.stop();
    clearRoomsForTest();
    runningServer = startRealtimeServer(0, {
      verifyFirebaseIdToken: async (idToken) => {
        if (idToken !== "valid-token") throw new Error("invalid token");
        return { uid: "firebase-host-123" };
      },
      chatRateLimit: { capacity: 100 },
    });

    const room = await createRoom({ name: "History Room" });
    const earlyClient = connectClient();
    await new Promise<void>((resolve) => earlyClient.once("connect", resolve));

    earlyClient.emit("room:join", {
      type: "room:join",
      roomId: room.id,
      displayName: "Early",
    });
    await waitForEvent(earlyClient, "presence:update");

    const sentMessages = waitForEvents(earlyClient, "chat:message", 55);
    for (let index = 0; index < 55; index += 1) {
      earlyClient.emit("chat:send", {
        type: "chat:send",
        roomId: room.id,
        body: `message-${index}`,
      });
    }
    await sentMessages;

    const lateClient = connectClient();
    await new Promise<void>((resolve) => lateClient.once("connect", resolve));
    const replayedMessages = waitForEvents(lateClient, "chat:message", 50);
    lateClient.emit("room:join", {
      type: "room:join",
      roomId: room.id,
      displayName: "Late",
    });

    const replay = await replayedMessages;
    expect(replay.map((event) => event.message.body)).toEqual(
      Array.from({ length: 50 }, (_, index) => `message-${index + 5}`),
    );

    earlyClient.close();
    lateClient.close();
  });

  test("rate limits chat floods per participant", async () => {
    const room = await createRoom({ name: "Limited Chat Room" });
    const client = connectClient();
    await new Promise<void>((resolve) => client.once("connect", resolve));

    client.emit("room:join", {
      type: "room:join",
      roomId: room.id,
      displayName: "Flooder",
    });
    await waitForEvent(client, "presence:update");

    const acceptedMessages = waitForEvents(client, "chat:message", 5);
    const rateLimitError = waitForEvent(client, "error");
    for (let index = 0; index < 6; index += 1) {
      client.emit("chat:send", {
        type: "chat:send",
        roomId: room.id,
        body: `burst-${index}`,
      });
    }

    await expect(acceptedMessages).resolves.toHaveLength(5);
    await expect(rateLimitError).resolves.toMatchObject({
      type: "error",
      message: "chat rate limit exceeded",
    });

    client.close();
  });

  test("rejects chat bodies over the shared schema cap", async () => {
    const room = await createRoom({ name: "Validation Chat Room" });
    const client = connectClient();
    await new Promise<void>((resolve) => client.once("connect", resolve));

    client.emit("room:join", {
      type: "room:join",
      roomId: room.id,
      displayName: "Validator",
    });
    await waitForEvent(client, "presence:update");

    const errorEvent = waitForEvent(client, "error");
    const noChatEvent = waitForNoEvent(client, "chat:message");
    client.emit("chat:send", {
      type: "chat:send",
      roomId: room.id,
      body: "x".repeat(2001),
    });

    await expect(errorEvent).resolves.toMatchObject({
      type: "error",
      message: "invalid payload for chat:send",
    });
    await expect(noChatEvent).resolves.toBeUndefined();

    client.close();
  });

  test("broadcasts host play pause and seek controls to the room", async () => {
    const room = await createRoom({ name: "Playback Room" });
    const host = connectClient();
    const participant = connectClient();

    await Promise.all([
      new Promise<void>((resolve) => host.once("connect", resolve)),
      new Promise<void>((resolve) => participant.once("connect", resolve)),
    ]);

    host.emit("room:join", {
      type: "room:join",
      roomId: room.id,
      displayName: "Host",
    });
    await waitForEvent(host, "presence:update");

    participant.emit("room:join", {
      type: "room:join",
      roomId: room.id,
      displayName: "Participant",
    });
    await waitForEvent(participant, "presence:update");

    const hostPlay = waitForEvent(host, "playback:update");
    const participantPlay = waitForEvent(participant, "playback:update");
    host.emit("playback:control", {
      type: "playback:control",
      roomId: room.id,
      action: "play",
      positionMs: 1_000,
    });

    await expect(hostPlay).resolves.toMatchObject({
      type: "playback:update",
      state: {
        roomId: room.id,
        positionMs: 1_000,
        isPlaying: true,
      },
    });
    await expect(participantPlay).resolves.toMatchObject({
      type: "playback:update",
      state: {
        roomId: room.id,
        positionMs: 1_000,
        isPlaying: true,
      },
    });

    await sleep(25);
    const participantPause = waitForEvent(participant, "playback:update");
    host.emit("playback:control", {
      type: "playback:control",
      roomId: room.id,
      action: "pause",
    });
    const pause = await participantPause;
    expect(pause.state.roomId).toBe(room.id);
    expect(pause.state.isPlaying).toBe(false);
    expect(pause.state.positionMs).toBeGreaterThanOrEqual(1_000);

    const participantSeek = waitForEvent(participant, "playback:update");
    host.emit("playback:control", {
      type: "playback:control",
      roomId: room.id,
      action: "seek",
      positionMs: 42_000,
    });
    await expect(participantSeek).resolves.toMatchObject({
      type: "playback:update",
      state: {
        roomId: room.id,
        positionMs: 42_000,
        isPlaying: false,
      },
    });

    host.close();
    participant.close();
  });

  test("rejects playback controls from non-host participants", async () => {
    const room = await createRoom({ name: "Host Authority Room" });
    const host = connectClient();
    const participant = connectClient();

    await Promise.all([
      new Promise<void>((resolve) => host.once("connect", resolve)),
      new Promise<void>((resolve) => participant.once("connect", resolve)),
    ]);

    host.emit("room:join", {
      type: "room:join",
      roomId: room.id,
      displayName: "Host",
    });
    await waitForEvent(host, "presence:update");

    participant.emit("room:join", {
      type: "room:join",
      roomId: room.id,
      displayName: "Participant",
    });
    await waitForEvent(participant, "presence:update");

    const errorEvent = waitForEvent(participant, "error");
    const noPlaybackForHost = waitForNoEvent(host, "playback:update");
    participant.emit("playback:control", {
      type: "playback:control",
      roomId: room.id,
      action: "play",
      positionMs: 5_000,
    });

    await expect(errorEvent).resolves.toMatchObject({
      type: "error",
      message: "only the host can control playback",
    });
    await expect(noPlaybackForHost).resolves.toBeUndefined();

    host.close();
    participant.close();
  });

  test("rejects playback controls from sockets that have not joined the room", async () => {
    const room = await createRoom({ name: "Unjoined Playback Room" });
    const client = connectClient();
    await new Promise<void>((resolve) => client.once("connect", resolve));

    const errorEvent = waitForEvent(client, "error");
    client.emit("playback:control", {
      type: "playback:control",
      roomId: room.id,
      action: "play",
      positionMs: 1_000,
    });

    await expect(errorEvent).resolves.toMatchObject({
      type: "error",
      message: "socket has not joined that room",
    });

    client.close();
  });

  test("returns current advanced playback state on resync request", async () => {
    const room = await createRoom({ name: "Resync Room" });
    const host = connectClient();
    const participant = connectClient();

    await Promise.all([
      new Promise<void>((resolve) => host.once("connect", resolve)),
      new Promise<void>((resolve) => participant.once("connect", resolve)),
    ]);

    host.emit("room:join", {
      type: "room:join",
      roomId: room.id,
      displayName: "Host",
    });
    await waitForEvent(host, "presence:update");

    participant.emit("room:join", {
      type: "room:join",
      roomId: room.id,
      displayName: "Participant",
    });
    await waitForEvent(participant, "presence:update");

    const initialUpdate = waitForEvent(participant, "playback:update");
    host.emit("playback:control", {
      type: "playback:control",
      roomId: room.id,
      action: "play",
      positionMs: 2_000,
    });
    await initialUpdate;

    await sleep(50);
    const resync = waitForEvent(participant, "playback:update");
    participant.emit("resync:request", {
      type: "resync:request",
      roomId: room.id,
    });

    const update = await resync;
    expect(update.state.roomId).toBe(room.id);
    expect(update.state.isPlaying).toBe(true);
    expect(update.state.positionMs).toBeGreaterThan(2_000);
    expect(Date.parse(update.state.updatedAt)).not.toBeNaN();

    host.close();
    participant.close();
  });

  test("rejects resync requests from sockets that have not joined the room", async () => {
    const room = await createRoom({ name: "Unjoined Resync Room" });
    const client = connectClient();
    await new Promise<void>((resolve) => client.once("connect", resolve));

    const errorEvent = waitForEvent(client, "error");
    client.emit("resync:request", {
      type: "resync:request",
      roomId: room.id,
    });

    await expect(errorEvent).resolves.toMatchObject({
      type: "error",
      message: "socket has not joined that room",
    });

    client.close();
  });

  test("rejects seek controls without a playback position", async () => {
    const room = await createRoom({ name: "Seek Validation Room" });
    const host = connectClient();
    await new Promise<void>((resolve) => host.once("connect", resolve));

    host.emit("room:join", {
      type: "room:join",
      roomId: room.id,
      displayName: "Host",
    });
    await waitForEvent(host, "presence:update");

    const errorEvent = waitForEvent(host, "error");
    const noPlayback = waitForNoEvent(host, "playback:update");
    host.emit("playback:control", {
      type: "playback:control",
      roomId: room.id,
      action: "seek",
    });

    await expect(errorEvent).resolves.toMatchObject({
      type: "error",
      message: "seek requires positionMs",
    });
    await expect(noPlayback).resolves.toBeUndefined();

    host.close();
  });

  test("allows non-host participants to add queue metadata and broadcasts server-stamped queue updates", async () => {
    const room = await createRoom({ name: "Shared Queue Room" });
    const host = connectClient();
    const participant = connectClient();

    await Promise.all([
      new Promise<void>((resolve) => host.once("connect", resolve)),
      new Promise<void>((resolve) => participant.once("connect", resolve)),
    ]);

    await joinRoom(host, room.id, "Host");
    const { presenceEvent } = await joinRoom(participant, room.id, "Contributor");
    const contributor = presenceEvent.participants.find((entry) => entry.displayName === "Contributor");
    expect(contributor).toBeDefined();

    const hostQueue = waitForEvent(host, "queue:update");
    const participantQueue = waitForEvent(participant, "queue:update");
    const playback = waitForEvent(host, "playback:update");
    participant.emit("queue:add", {
      type: "queue:add",
      roomId: room.id,
      item: {
        platform: "youtube",
        externalId: "dQw4w9WgXcQ",
        title: "First video",
      },
    });

    const [hostQueueUpdate, participantQueueUpdate, playbackUpdate] = await Promise.all([
      hostQueue,
      participantQueue,
      playback,
    ]);
    expect(hostQueueUpdate.queue).toHaveLength(1);
    expect(participantQueueUpdate.queue).toEqual(hostQueueUpdate.queue);
    expect(hostQueueUpdate.queue[0]).toMatchObject({
      roomId: room.id,
      platform: "youtube",
      externalId: "dQw4w9WgXcQ",
      title: "First video",
      addedByParticipantId: contributor?.id,
    });
    expect(hostQueueUpdate.queue[0].id).toBeString();
    expect(Date.parse(hostQueueUpdate.queue[0].addedAt)).not.toBeNaN();
    expect(playbackUpdate.state).toMatchObject({
      roomId: room.id,
      currentQueueItemId: hostQueueUpdate.queue[0].id,
      positionMs: 0,
      isPlaying: false,
    });

    host.close();
    participant.close();
  });

  test("rejects queue add from sockets that have not joined the room and missing rooms", async () => {
    const room = await createRoom({ name: "Queue Rejection Room" });
    const unjoined = connectClient();
    const joined = connectClient();

    await Promise.all([
      new Promise<void>((resolve) => unjoined.once("connect", resolve)),
      new Promise<void>((resolve) => joined.once("connect", resolve)),
    ]);

    const unjoinedError = waitForEvent(unjoined, "error");
    unjoined.emit("queue:add", {
      type: "queue:add",
      roomId: room.id,
      item: {
        platform: "youtube",
        externalId: "abc123",
        title: "Unjoined video",
      },
    });
    await expect(unjoinedError).resolves.toMatchObject({
      type: "error",
      message: "socket has not joined that room",
    });

    await joinRoom(joined, room.id, "Joined");
    clearRoomsForTest();
    const missingRoomError = waitForEvent(joined, "error");
    joined.emit("queue:add", {
      type: "queue:add",
      roomId: room.id,
      item: {
        platform: "youtube",
        externalId: "abc123",
        title: "Missing room video",
      },
    });
    await expect(missingRoomError).resolves.toMatchObject({
      type: "error",
      message: "room not found",
    });

    unjoined.close();
    joined.close();
  });

  test("rejects queue add payloads that include client-controlled server metadata", async () => {
    const room = await createRoom({ name: "Queue Validation Room" });
    const client = connectClient();
    await new Promise<void>((resolve) => client.once("connect", resolve));
    await joinRoom(client, room.id, "Validator");

    const errorEvent = waitForEvent(client, "error");
    const noQueueEvent = waitForNoEvent(client, "queue:update");
    client.emit("queue:add", {
      type: "queue:add",
      roomId: room.id,
      item: {
        platform: "youtube",
        externalId: "abc123",
        title: "Spoofed video",
        addedByParticipantId: "client-spoof",
      },
    });

    await expect(errorEvent).resolves.toMatchObject({
      type: "error",
      message: "invalid payload for queue:add",
    });
    await expect(noQueueEvent).resolves.toBeUndefined();

    client.close();
  });

  test("advances the queue on playback ended and stops playback when the queue becomes empty", async () => {
    const room = await createRoom({ name: "Queue Advance Room" });
    const host = connectClient();
    const participant = connectClient();

    await Promise.all([
      new Promise<void>((resolve) => host.once("connect", resolve)),
      new Promise<void>((resolve) => participant.once("connect", resolve)),
    ]);

    await joinRoom(host, room.id, "Host");
    await joinRoom(participant, room.id, "Participant");

    const firstQueueUpdate = waitForEvent(host, "queue:update");
    const firstPlaybackUpdate = waitForEvent(host, "playback:update");
    host.emit("queue:add", {
      type: "queue:add",
      roomId: room.id,
      item: {
        platform: "youtube",
        externalId: "first-video",
        title: "First video",
      },
    });
    const [firstQueue, firstPlayback] = await Promise.all([firstQueueUpdate, firstPlaybackUpdate]);
    expect(firstPlayback.state.currentQueueItemId).toBe(firstQueue.queue[0].id);

    const secondQueueUpdate = waitForEvent(host, "queue:update");
    const noSecondPlaybackUpdate = waitForNoEvent(host, "playback:update");
    participant.emit("queue:add", {
      type: "queue:add",
      roomId: room.id,
      item: {
        platform: "youtube",
        externalId: "second-video",
        title: "Second video",
      },
    });
    const secondQueue = await secondQueueUpdate;
    await expect(noSecondPlaybackUpdate).resolves.toBeUndefined();
    expect(secondQueue.queue.map((item) => item.externalId)).toEqual(["first-video", "second-video"]);

    const advancedQueueUpdate = waitForEvent(host, "queue:update");
    const advancedPlaybackUpdate = waitForEvent(host, "playback:update");
    participant.emit("playback:ended", {
      type: "playback:ended",
      roomId: room.id,
      queueItemId: firstQueue.queue[0].id,
    });
    const [advancedQueue, advancedPlayback] = await Promise.all([advancedQueueUpdate, advancedPlaybackUpdate]);
    expect(advancedQueue.queue.map((item) => item.externalId)).toEqual(["second-video"]);
    expect(advancedPlayback.state).toMatchObject({
      roomId: room.id,
      currentQueueItemId: advancedQueue.queue[0].id,
      positionMs: 0,
      isPlaying: true,
    });

    const emptyQueueUpdate = waitForEvent(host, "queue:update");
    const stoppedPlaybackUpdate = waitForEvent(host, "playback:update");
    host.emit("playback:ended", {
      type: "playback:ended",
      roomId: room.id,
      queueItemId: advancedQueue.queue[0].id,
    });
    const [emptyQueue, stoppedPlayback] = await Promise.all([emptyQueueUpdate, stoppedPlaybackUpdate]);
    expect(emptyQueue.queue).toEqual([]);
    expect(stoppedPlayback.state).toMatchObject({
      roomId: room.id,
      currentQueueItemId: null,
      positionMs: 0,
      isPlaying: false,
    });

    host.close();
    participant.close();
  });

  test("rejects playback ended notifications from unjoined sockets and rooms without a current item", async () => {
    const room = await createRoom({ name: "Ended Rejection Room" });
    const unjoined = connectClient();
    const joined = connectClient();

    await Promise.all([
      new Promise<void>((resolve) => unjoined.once("connect", resolve)),
      new Promise<void>((resolve) => joined.once("connect", resolve)),
    ]);

    const unjoinedError = waitForEvent(unjoined, "error");
    unjoined.emit("playback:ended", {
      type: "playback:ended",
      roomId: room.id,
      queueItemId: "missing-item",
    });
    await expect(unjoinedError).resolves.toMatchObject({
      type: "error",
      message: "socket has not joined that room",
    });

    await joinRoom(joined, room.id, "Joined");
    const noCurrentItemError = waitForEvent(joined, "error");
    joined.emit("playback:ended", {
      type: "playback:ended",
      roomId: room.id,
      queueItemId: "missing-item",
    });
    await expect(noCurrentItemError).resolves.toMatchObject({
      type: "error",
      message: "no current item to advance",
    });

    unjoined.close();
    joined.close();
  });

  test("ignores duplicate playback ended events for the same item without skipping the next item", async () => {
    const room = await createRoom({ name: "Duplicate Ended Room" });
    const host = connectClient();
    const participant = connectClient();

    await Promise.all([
      new Promise<void>((resolve) => host.once("connect", resolve)),
      new Promise<void>((resolve) => participant.once("connect", resolve)),
    ]);

    await joinRoom(host, room.id, "Host");
    await joinRoom(participant, room.id, "Participant");

    const firstQueueUpdate = waitForEvent(host, "queue:update");
    const firstPlaybackUpdate = waitForEvent(host, "playback:update");
    host.emit("queue:add", {
      type: "queue:add",
      roomId: room.id,
      item: {
        platform: "youtube",
        externalId: "first-video",
        title: "First video",
      },
    });
    const [firstQueue] = await Promise.all([firstQueueUpdate, firstPlaybackUpdate]);

    const secondQueueUpdate = waitForEvent(host, "queue:update");
    participant.emit("queue:add", {
      type: "queue:add",
      roomId: room.id,
      item: {
        platform: "youtube",
        externalId: "second-video",
        title: "Second video",
      },
    });
    const secondQueue = await secondQueueUpdate;
    const endedQueueItemId = secondQueue.queue[0].id;
    const nextQueueItemId = secondQueue.queue[1].id;

    const advancedQueueUpdate = waitForEvent(host, "queue:update");
    const advancedPlaybackUpdate = waitForEvent(host, "playback:update");
    participant.emit("playback:ended", {
      type: "playback:ended",
      roomId: room.id,
      queueItemId: endedQueueItemId,
    });
    const [advancedQueue, advancedPlayback] = await Promise.all([advancedQueueUpdate, advancedPlaybackUpdate]);
    expect(advancedQueue.queue.map((item) => item.id)).toEqual([nextQueueItemId]);
    expect(advancedPlayback.state.currentQueueItemId).toBe(nextQueueItemId);

    const noDuplicateQueueUpdate = waitForNoEvent(host, "queue:update");
    const noDuplicatePlaybackUpdate = waitForNoEvent(host, "playback:update");
    participant.emit("playback:ended", {
      type: "playback:ended",
      roomId: room.id,
      queueItemId: endedQueueItemId,
    });
    await expect(noDuplicateQueueUpdate).resolves.toBeUndefined();
    await expect(noDuplicatePlaybackUpdate).resolves.toBeUndefined();

    const resync = waitForEvent(host, "playback:update");
    host.emit("resync:request", {
      type: "resync:request",
      roomId: room.id,
    });
    await expect(resync).resolves.toMatchObject({
      type: "playback:update",
      state: {
        roomId: room.id,
        currentQueueItemId: nextQueueItemId,
        isPlaying: true,
      },
    });

    expect(firstQueue.queue[0].id).toBe(endedQueueItemId);
    host.close();
    participant.close();
  });

  test("ignores stale playback ended events that do not match the current queue item", async () => {
    const room = await createRoom({ name: "Stale Ended Room" });
    const host = connectClient();
    await new Promise<void>((resolve) => host.once("connect", resolve));
    await joinRoom(host, room.id, "Host");

    const queueUpdate = waitForEvent(host, "queue:update");
    const playbackUpdate = waitForEvent(host, "playback:update");
    host.emit("queue:add", {
      type: "queue:add",
      roomId: room.id,
      item: {
        platform: "youtube",
        externalId: "current-video",
        title: "Current video",
      },
    });
    const [queue, playback] = await Promise.all([queueUpdate, playbackUpdate]);
    expect(playback.state.currentQueueItemId).toBe(queue.queue[0].id);

    const noStaleQueueUpdate = waitForNoEvent(host, "queue:update");
    const noStalePlaybackUpdate = waitForNoEvent(host, "playback:update");
    host.emit("playback:ended", {
      type: "playback:ended",
      roomId: room.id,
      queueItemId: "stale-item-id",
    });
    await expect(noStaleQueueUpdate).resolves.toBeUndefined();
    await expect(noStalePlaybackUpdate).resolves.toBeUndefined();

    const resync = waitForEvent(host, "playback:update");
    host.emit("resync:request", {
      type: "resync:request",
      roomId: room.id,
    });
    await expect(resync).resolves.toMatchObject({
      type: "playback:update",
      state: {
        roomId: room.id,
        currentQueueItemId: queue.queue[0].id,
        isPlaying: false,
      },
    });

    host.close();
  });

  test("rejects malformed client payloads with an error event", async () => {
    const client = connectClient();
    await new Promise<void>((resolve) => client.once("connect", resolve));

    const errorEvent = waitForEvent(client, "error");
    client.emit("room:join", { type: "room:join", roomId: "", displayName: "" });

    await expect(errorEvent).resolves.toMatchObject({
      type: "error",
      message: "invalid payload for room:join",
    });

    client.close();
  });

  test("rejects HTTP long-polling connections", async () => {
    const response = await fetch(`${runningServer.url}/socket.io/?EIO=4&transport=polling`);

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      message: "websocket transport required",
    });
  });

  test("rejects unauthenticated room creation", async () => {
    const response = await fetch(`${runningServer.url}/rooms`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "No Auth Room" }),
    });

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      error: "missing bearer token",
    });
  });

  test("handles browser preflight for room creation without auth", async () => {
    const response = await fetch(`${runningServer.url}/rooms`, {
      method: "OPTIONS",
      headers: {
        origin: "http://localhost:3000",
        "access-control-request-method": "POST",
        "access-control-request-headers": "authorization, content-type",
      },
    });

    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe("http://localhost:3000");
    expect(response.headers.get("access-control-allow-methods")).toBe("GET, POST, OPTIONS");
    expect(response.headers.get("access-control-allow-headers")).toBe("Authorization, Content-Type");
    expect(response.headers.get("vary")).toBe("Origin");
  });

  test("adds CORS headers to room creation success and auth errors", async () => {
    const success = await fetch(`${runningServer.url}/rooms`, {
      method: "POST",
      headers: {
        authorization: "Bearer valid-token",
        "content-type": "application/json",
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({ name: "Browser Room" }),
    });

    expect(success.status).toBe(201);
    expect(success.headers.get("access-control-allow-origin")).toBe("http://localhost:3000");
    expect(success.headers.get("access-control-allow-methods")).toBe("GET, POST, OPTIONS");
    expect(success.headers.get("access-control-allow-headers")).toBe("Authorization, Content-Type");

    const authError = await fetch(`${runningServer.url}/rooms`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({ name: "No Auth Room" }),
    });

    expect(authError.status).toBe(401);
    expect(authError.headers.get("access-control-allow-origin")).toBe("http://localhost:3000");
    await expect(authError.json()).resolves.toMatchObject({ error: "missing bearer token" });
  });

  test("does not allow unconfigured browser origins for room creation", async () => {
    const response = await fetch(`${runningServer.url}/rooms`, {
      method: "OPTIONS",
      headers: {
        origin: "https://evil.example",
        "access-control-request-method": "POST",
      },
    });

    expect(response.status).toBe(403);
    expect(response.headers.get("access-control-allow-origin")).toBeNull();
    await expect(response.json()).resolves.toMatchObject({ error: "origin not allowed" });
  });

  test("creates rooms with a verified Firebase token and server-generated id", async () => {
    const response = await fetch(`${runningServer.url}/rooms`, {
      method: "POST",
      headers: {
        authorization: "Bearer valid-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        id: "client-chosen-id",
        name: "Created Room",
        platform: "youtube",
      }),
    });

    expect(response.status).toBe(201);
    const payload = (await response.json()) as { room: Room; joinUrl?: string };

    expect(payload.room).toMatchObject({
      name: "Created Room",
      hostId: "firebase-host-123",
      platform: "youtube",
      isPublic: true,
    });
    expect(payload.room.id).toBeString();
    expect(payload.room.id).not.toBe("client-chosen-id");
    expect(Date.parse(payload.room.createdAt)).not.toBeNaN();
    expect(payload.joinUrl).toBe(`http://localhost:3000/room/${payload.room.id}`);
  });

  test("rejects room creation when Firebase credentials are absent and no verifier is injected", async () => {
    runningServer.stop();
    clearRoomsForTest();
    delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
    delete process.env.FIREBASE_CONFIG;
    runningServer = startRealtimeServer(0);

    const response = await fetch(`${runningServer.url}/rooms`, {
      method: "POST",
      headers: {
        authorization: "Bearer any-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({ name: "No Firebase Config" }),
    });

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      error:
        "Firebase Admin credentials are not configured. Set FIREBASE_SERVICE_ACCOUNT_JSON, GOOGLE_APPLICATION_CREDENTIALS, or FIREBASE_CONFIG.",
    });
  });

  test("emits an error when an anonymous participant joins a missing room", async () => {
    const client = connectClient();
    await new Promise<void>((resolve) => client.once("connect", resolve));

    const errorEvent = waitForEvent(client, "error");
    client.emit("room:join", {
      type: "room:join",
      roomId: "missing-room",
      displayName: "Noah",
    });

    await expect(errorEvent).resolves.toMatchObject({
      type: "error",
      message: "room not found",
    });

    client.close();
  });

  test("allows anonymous participants to join an existing room", async () => {
    const room = await createRoom({ name: "Anonymous Join Room" });
    const client = connectClient();
    await new Promise<void>((resolve) => client.once("connect", resolve));

    const presence = waitForEvent(client, "presence:update");
    client.emit("room:join", {
      type: "room:join",
      roomId: room.id,
      displayName: "Anon",
    });

    await expect(presence).resolves.toMatchObject({
      type: "presence:update",
      roomId: room.id,
      participants: [
        {
          displayName: "Anon",
          roomId: room.id,
          isHost: true,
          canTalk: false,
        },
      ],
    });

    client.close();
  });

  test("lists only public rooms with frontend-ready room fields", async () => {
    const publicRoom = await createRoom({ name: "Public Room", platform: "youtube", isPublic: true });
    const privateRoom = await createRoom({ name: "Private Room", platform: "spotify", isPublic: false });

    const rooms = await listRooms();

    expect(rooms).toHaveLength(1);
    expect(rooms[0]).toMatchObject({
      id: publicRoom.id,
      name: "Public Room",
      hostId: "firebase-host-123",
      platform: "youtube",
      isPublic: true,
      participantCount: 0,
    });
    expect(Date.parse(rooms[0].createdAt)).not.toBeNaN();
    expect(rooms.some((room) => room.id === privateRoom.id)).toBe(false);
  });

  test("reflects room participant count changes in the public room list", async () => {
    const room = await createRoom({ name: "Counted Room" });
    const firstClient = connectClient();
    const secondClient = connectClient();

    await Promise.all([
      new Promise<void>((resolve) => firstClient.once("connect", resolve)),
      new Promise<void>((resolve) => secondClient.once("connect", resolve)),
    ]);

    firstClient.emit("room:join", {
      type: "room:join",
      roomId: room.id,
      displayName: "First",
    });
    await waitForEvent(firstClient, "presence:update");

    secondClient.emit("room:join", {
      type: "room:join",
      roomId: room.id,
      displayName: "Second",
    });
    await waitForEvent(secondClient, "presence:update");

    await expect(listRooms()).resolves.toContainEqual(
      expect.objectContaining({
        id: room.id,
        participantCount: 2,
      }),
    );

    const remainingPresence = waitForEvent(firstClient, "presence:update");
    secondClient.emit("room:leave", {
      type: "room:leave",
      roomId: room.id,
    });
    await remainingPresence;

    await expect(listRooms()).resolves.toContainEqual(
      expect.objectContaining({
        id: room.id,
        participantCount: 1,
      }),
    );

    firstClient.close();
    secondClient.close();
  });

  test("serves healthz separately with the current room count", async () => {
    const room = await createRoom({ name: "Health Room" });
    const client = connectClient();
    await new Promise<void>((resolve) => client.once("connect", resolve));

    client.emit("room:join", {
      type: "room:join",
      roomId: room.id,
      displayName: "Heidi",
    });
    await waitForEvent(client, "presence:update");

    const response = await fetch(`${runningServer.url}/healthz`);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ status: "ok", rooms: 1 });

    client.close();
  });
});
