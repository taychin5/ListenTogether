"use client";

import { useEffect, useRef, useState } from "react";
import type {
  ChatMessage,
  Participant,
  PlaybackState,
  QueueItem,
  WSServerEvent,
} from "@listen-together/shared";
import { connectToRoom } from "../../../lib/ws-client";
import { YouTubePlayer } from "./youtube-player";

const CHAT_BODY_MAX_LENGTH = 2000;
const YOUTUBE_VIDEO_ID_PATTERN = /^[a-zA-Z0-9_-]{11}$/;

type RoomConnection = ReturnType<typeof connectToRoom>;
type FrontendQueueAddEvent = {
  type: "queue:add";
  roomId: string;
  item: {
    platform: "youtube";
    externalId: string;
    title: string;
  };
};
type FrontendPlaybackEndedEvent = { type: "playback:ended"; roomId: string; queueItemId: string };
type FrontendRoomEvent = Parameters<RoomConnection["send"]>[0] | FrontendQueueAddEvent | FrontendPlaybackEndedEvent;

function socketUrl() {
  return process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:8080";
}

function messageTime(sentAt: string) {
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(sentAt));
}

function extractYouTubeVideoId(value: string) {
  const trimmedValue = value.trim();
  if (YOUTUBE_VIDEO_ID_PATTERN.test(trimmedValue)) return trimmedValue;

  try {
    const url = new URL(trimmedValue);
    const hostname = url.hostname.replace(/^www\./, "");

    if (hostname === "youtu.be") {
      const videoId = url.pathname.split("/").filter(Boolean)[0];
      return videoId && YOUTUBE_VIDEO_ID_PATTERN.test(videoId) ? videoId : null;
    }

    if (hostname.endsWith("youtube.com") || hostname.endsWith("youtube-nocookie.com")) {
      const watchId = url.searchParams.get("v");
      if (watchId && YOUTUBE_VIDEO_ID_PATTERN.test(watchId)) return watchId;

      const parts = url.pathname.split("/").filter(Boolean);
      const candidate =
        parts[0] === "embed" || parts[0] === "shorts" || parts[0] === "live" ? parts[1] : null;
      return candidate && YOUTUBE_VIDEO_ID_PATTERN.test(candidate) ? candidate : null;
    }
  } catch {
    return null;
  }

  return null;
}

export function AnonymousJoinPanel({ roomId }: { roomId: string }) {
  const connectionRef = useRef<ReturnType<typeof connectToRoom> | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [hasJoined, setHasJoined] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [localParticipantId, setLocalParticipantId] = useState<string | null>(null);
  const [reportedMessageIds, setReportedMessageIds] = useState<Set<string>>(() => new Set());
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [playbackState, setPlaybackState] = useState<PlaybackState | null>(null);
  const [chatBody, setChatBody] = useState("");
  const [queueVideoInput, setQueueVideoInput] = useState("");
  const [queueTitle, setQueueTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const lastEndedQueueItemIdRef = useRef<string | null>(null);

  const currentQueueItem =
    playbackState?.currentQueueItemId
      ? queue.find((item) => item.id === playbackState.currentQueueItemId)
      : null;
  const currentVideoId = currentQueueItem?.platform === "youtube" ? currentQueueItem.externalId : null;

  useEffect(() => {
    return () => {
      connectionRef.current?.send({ type: "room:leave", roomId });
      connectionRef.current?.close();
    };
  }, [roomId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  useEffect(() => {
    lastEndedQueueItemIdRef.current = null;
  }, [playbackState?.currentQueueItemId]);

  function sendRoomEvent(event: FrontendRoomEvent) {
    connectionRef.current?.send(event as Parameters<RoomConnection["send"]>[0]);
  }

  function handleServerEvent(event: WSServerEvent) {
    if (event.type === "presence:update" && event.roomId === roomId) {
      setParticipants(event.participants);
      const joinedName = displayName.trim();
      if (joinedName) {
        const likelyLocalParticipant = event.participants
          .filter((participant) => participant.displayName === joinedName)
          .sort((left, right) => Date.parse(right.connectedAt) - Date.parse(left.connectedAt))[0];
        setLocalParticipantId(likelyLocalParticipant?.id ?? null);
      }
      setHasJoined(true);
      setIsJoining(false);
      sendRoomEvent({ type: "resync:request", roomId });
      return;
    }

    if (event.type === "chat:message" && event.message.roomId === roomId) {
      setMessages((currentMessages) => {
        if (currentMessages.some((message) => message.id === event.message.id)) {
          return currentMessages;
        }

        return [...currentMessages, event.message];
      });
      return;
    }

    if (event.type === "chat:report:recorded" && event.report.roomId === roomId) {
      setReportedMessageIds((currentReportedMessageIds) => {
        const nextReportedMessageIds = new Set(currentReportedMessageIds);
        nextReportedMessageIds.add(event.report.messageId);
        return nextReportedMessageIds;
      });
      return;
    }

    if (event.type === "queue:update" && event.roomId === roomId) {
      setQueue(event.queue);
      return;
    }

    if (event.type === "playback:update" && event.state.roomId === roomId) {
      setPlaybackState(event.state);
      return;
    }

    if (event.type === "error") {
      setError(event.message);
      setIsJoining(false);
    }
  }

  function handleJoin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = displayName.trim();
    if (!trimmedName) return;

    setError(null);
    setIsJoining(true);
    const connection =
      connectionRef.current ??
      connectToRoom(socketUrl(), (serverEvent) => handleServerEvent(serverEvent));

    connectionRef.current = connection;
    connection.send({ type: "room:join", roomId, displayName: trimmedName });
  }

  function handleSendChat(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedBody = chatBody.trim();

    if (!trimmedBody || !connectionRef.current) return;

    setError(null);
    sendRoomEvent({
      type: "chat:send",
      roomId,
      body: trimmedBody.slice(0, CHAT_BODY_MAX_LENGTH),
    });
    setChatBody("");
  }

  function handleReportMessage(message: ChatMessage) {
    if (!connectionRef.current || !hasJoined || reportedMessageIds.has(message.id)) return;

    setError(null);
    sendRoomEvent({
      type: "chat:report",
      roomId,
      messageId: message.id,
    });
  }

  function handleAddQueueItem(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!connectionRef.current || !hasJoined) return;

    const videoId = extractYouTubeVideoId(queueVideoInput);
    const title = queueTitle.trim();

    if (!videoId) {
      setError("Enter a valid YouTube video ID or URL.");
      return;
    }

    if (!title) {
      setError("Add a title so everyone can recognize the queued video.");
      return;
    }

    setError(null);
    sendRoomEvent({
      type: "queue:add",
      roomId,
      item: {
        platform: "youtube",
        externalId: videoId,
        title,
      },
    });
    setQueueVideoInput("");
    setQueueTitle("");
  }

  function handlePlaybackControl(action: "play" | "pause" | "seek", positionMs?: number) {
    if (!connectionRef.current || !hasJoined) return;

    setError(null);
    sendRoomEvent({
      type: "playback:control",
      roomId,
      action,
      positionMs,
    });
  }

  function handleResync() {
    if (!connectionRef.current || !hasJoined) return;

    setError(null);
    sendRoomEvent({ type: "resync:request", roomId });
  }

  function handlePlaybackEnded(queueItemId: string) {
    if (!connectionRef.current || !hasJoined || !currentQueueItem) return;
    if (queueItemId !== currentQueueItem.id) return;
    if (lastEndedQueueItemIdRef.current === queueItemId) return;

    lastEndedQueueItemIdRef.current = queueItemId;
    setError(null);
    sendRoomEvent({ type: "playback:ended", roomId, queueItemId });
  }

  return (
    <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-6">
        <YouTubePlayer
          key={currentQueueItem?.id ?? "empty-player"}
          videoId={currentVideoId}
          currentQueueItemId={currentQueueItem?.id ?? null}
          playbackState={playbackState}
          hasJoined={hasJoined}
          canSendControls={hasJoined}
          onControl={handlePlaybackControl}
          onEnded={handlePlaybackEnded}
          onResync={handleResync}
        />

        <section className="lt-card">
          <div className="lt-card-header">
            <h2 className="lt-title text-xl">Shared queue</h2>
            <p className="lt-copy mt-2 max-w-2xl text-sm leading-6">
              Add YouTube videos after joining. Queue changes arrive live from the room server.
            </p>
          </div>

          <div className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(260px,320px)]">
            <div>
              {queue.length > 0 ? (
                <ol className="space-y-2">
                  {queue.map((item, index) => {
                    const isCurrent = item.id === playbackState?.currentQueueItemId;

                    return (
                      <li key={item.id} className="lt-card-soft flex gap-3 p-3">
                        <span className="mt-0.5 w-7 shrink-0 text-right font-mono text-xs text-neutral-500" aria-hidden="true">
                          {index + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate font-medium text-neutral-100">{item.title}</p>
                            {isCurrent ? (
                              <span className="lt-badge-success lt-badge">
                                Playing now
                              </span>
                            ) : null}
                          </div>
                          <p className="lt-copy mt-1 truncate text-xs">
                            {item.platform === "youtube" ? "YouTube" : "Spotify"} · {item.externalId}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <div className="lt-state flex min-h-40 items-center justify-center p-6 text-center">
                  <p className="max-w-sm text-sm leading-6">
                    Nothing is queued yet. Join the room, paste a YouTube link, and the first video will start the session.
                  </p>
                </div>
              )}
            </div>

            <form onSubmit={handleAddQueueItem} className="space-y-4">
              <label className="lt-label block">
                YouTube video ID or URL
                <input
                  value={queueVideoInput}
                  onChange={(event) => setQueueVideoInput(event.target.value)}
                  className="lt-input mt-2 px-3 py-2 text-base"
                  placeholder="https://youtu.be/..."
                  disabled={!hasJoined}
                  required
                />
              </label>
              <label className="lt-label block">
                Title
                <input
                  value={queueTitle}
                  onChange={(event) => setQueueTitle(event.target.value)}
                  className="lt-input mt-2 px-3 py-2 text-base"
                  maxLength={120}
                  disabled={!hasJoined}
                  required
                />
              </label>
              <button
                type="submit"
                className="lt-button-primary w-full"
                disabled={!hasJoined || !queueVideoInput.trim() || !queueTitle.trim()}
              >
                Add to queue
              </button>
            </form>
          </div>
        </section>

        <div className="lt-card flex min-h-[520px] flex-col">
        <div className="lt-card-header">
          <h2 className="lt-title text-xl">Room chat</h2>
          <p className="lt-copy mt-2 max-w-2xl text-sm leading-6">
            Join with a display name, then chat with everyone in this room.
          </p>

          <form onSubmit={handleJoin} className="mt-5 flex flex-col gap-3 sm:flex-row">
            <label className="lt-label flex-1">
              Display name
              <input
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                className="lt-input mt-2 px-3 py-2 text-base"
                maxLength={40}
                autoComplete="nickname"
                disabled={hasJoined || isJoining}
                required
              />
            </label>
            <button
              type="submit"
              className="lt-button-primary self-end"
              disabled={hasJoined || isJoining}
            >
              {isJoining ? "Joining..." : hasJoined ? "Joined" : "Join room"}
            </button>
          </form>

          {hasJoined ? (
            <p className="lt-state-success mt-4 p-3 text-sm">
              Joined room code <span className="font-mono font-semibold">{roomId}</span>.
            </p>
          ) : null}
          {error ? (
            <p className="lt-state-error mt-4 p-3 text-sm" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <div className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto p-5" aria-live="polite">
            {messages.length > 0 ? (
              <ol className="space-y-4">
                {messages.map((message) => {
                  const isOwnMessage = message.participantId === localParticipantId;
                  const isReported = reportedMessageIds.has(message.id);

                  return (
                    <li key={message.id} className="max-w-3xl">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-medium text-neutral-100">{message.displayName}</span>
                        <time className="lt-copy text-xs" dateTime={message.sentAt}>
                          {messageTime(message.sentAt)}
                        </time>
                        {hasJoined && !isOwnMessage ? (
                          <button
                            type="button"
                            className="min-h-11 rounded border border-transparent px-2 text-xs font-medium text-neutral-400 transition hover:border-[var(--lt-line)] hover:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-[var(--lt-accent)] disabled:cursor-default disabled:text-neutral-500"
                            onClick={() => handleReportMessage(message)}
                            disabled={isReported}
                            aria-label={`Report message from ${message.displayName}`}
                          >
                            {isReported ? "Reported" : "Report"}
                          </button>
                        ) : null}
                      </div>
                      <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-neutral-300">
                        {message.body}
                      </p>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <div className="lt-state flex min-h-[280px] items-center justify-center p-6 text-center">
                <p className="max-w-sm text-sm leading-6">
                  Messages will appear here. Join the room to say hi without creating an account.
                </p>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <form onSubmit={handleSendChat} className="border-t border-[var(--lt-line)] p-4">
            <label className="sr-only" htmlFor="chat-message">
              Message
            </label>
            <textarea
              id="chat-message"
              value={chatBody}
              onChange={(event) => setChatBody(event.target.value.slice(0, CHAT_BODY_MAX_LENGTH))}
              className="lt-input min-h-24 resize-none px-3 py-2 text-base"
              maxLength={CHAT_BODY_MAX_LENGTH}
              disabled={!hasJoined}
            />
            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="lt-copy text-xs">
                {chatBody.length}/{CHAT_BODY_MAX_LENGTH}
              </p>
              <button
                type="submit"
                className="lt-button-primary"
                disabled={!hasJoined || chatBody.trim().length === 0}
              >
                Send
              </button>
            </div>
          </form>
        </div>
      </div>
      </div>

      <aside className="lt-card-soft p-5" aria-live="polite">
        <div className="flex items-center justify-between gap-3">
          <h2 className="lt-title text-lg">Presence</h2>
          <span className="lt-badge">{participants.length} here</span>
        </div>
        {participants.length > 0 ? (
          <ul className="mt-4 space-y-2">
            {participants.map((participant) => (
              <li
                key={participant.id}
                className="lt-card flex items-center justify-between px-3 py-2"
              >
                <span className="truncate font-medium text-neutral-100">{participant.displayName}</span>
                {participant.isHost ? (
                  <span className="lt-badge-success lt-badge ml-3">
                    Host
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="lt-copy mt-4 text-sm leading-6">
            Join to see who is listening with you.
          </p>
        )}
      </aside>
    </section>
  );
}
