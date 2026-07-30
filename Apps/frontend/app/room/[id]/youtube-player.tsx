"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PlaybackState } from "@listen-together/shared";

type PlayerAction = "play" | "pause" | "seek";

interface YouTubePlayerProps {
  videoId: string | null;
  currentQueueItemId: string | null;
  playbackState: PlaybackState | null;
  hasJoined: boolean;
  canSendControls: boolean;
  onControl: (action: PlayerAction, positionMs?: number) => void;
  onEnded: (queueItemId: string) => void;
  onResync: () => void;
}

type YouTubePlayerInstance = {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  loadVideoById: (videoId: string, startSeconds?: number) => void;
  cueVideoById: (videoId: string, startSeconds?: number) => void;
  getCurrentTime: () => number;
  destroy: () => void;
};

type YouTubePlayerConstructor = new (
  element: HTMLElement,
  options: {
    videoId?: string;
    host?: string;
    width: string;
    height: string;
    playerVars: Record<string, string | number>;
    events: {
      onReady: () => void;
      onStateChange: (event: { data: number }) => void;
      onError?: (event: { data: number }) => void;
    };
  },
) => YouTubePlayerInstance;

declare global {
  interface Window {
    YT?: {
      Player: YouTubePlayerConstructor;
      PlayerState: {
        PLAYING: number;
        PAUSED: number;
        ENDED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let youtubeApiPromise: Promise<void> | null = null;

function loadYouTubeApi() {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  if (youtubeApiPromise) return youtubeApiPromise;

  youtubeApiPromise = new Promise((resolve) => {
    const previousReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previousReady?.();
      resolve();
    };

    if (!document.querySelector("script[src='https://www.youtube.com/iframe_api']")) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      document.head.appendChild(script);
    }
  });

  return youtubeApiPromise;
}

function targetPositionMs(state: PlaybackState) {
  if (!state.isPlaying) return state.positionMs;

  const elapsedMs = Date.now() - new Date(state.updatedAt).getTime();
  return Math.max(0, state.positionMs + elapsedMs);
}

function formatTime(seconds: number) {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safeSeconds / 60);
  const remainder = safeSeconds % 60;
  return `${minutes}:${remainder.toString().padStart(2, "0")}`;
}

export function YouTubePlayer({
  videoId,
  currentQueueItemId,
  playbackState,
  hasJoined,
  canSendControls,
  onControl,
  onEnded,
  onResync,
}: YouTubePlayerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YouTubePlayerInstance | null>(null);
  const lastVideoIdRef = useRef<string | null>(null);
  const applyingRemoteUpdateRef = useRef(false);
  const currentQueueItemIdRef = useRef(currentQueueItemId);
  const canSendControlsRef = useRef(canSendControls);
  const onControlRef = useRef(onControl);
  const onEndedRef = useRef(onEnded);
  const [isReady, setIsReady] = useState(false);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [seekSeconds, setSeekSeconds] = useState(0);

  const playerOrigin = useMemo(() => {
    if (typeof window === "undefined") return "";
    return window.location.origin;
  }, []);

  useEffect(() => {
    currentQueueItemIdRef.current = currentQueueItemId;
    canSendControlsRef.current = canSendControls;
    onControlRef.current = onControl;
    onEndedRef.current = onEnded;
  }, [canSendControls, currentQueueItemId, onControl, onEnded]);

  useEffect(() => {
    let isCancelled = false;
    if (!videoId) return () => undefined;

    loadYouTubeApi().then(() => {
      if (isCancelled || !mountRef.current || playerRef.current || !window.YT?.Player) return;

      playerRef.current = new window.YT.Player(mountRef.current, {
        videoId,
        host: "https://www.youtube-nocookie.com",
        width: "100%",
        height: "100%",
        playerVars: {
          controls: 1,
          disablekb: 0,
          enablejsapi: 1,
          fs: 1,
          modestbranding: 1,
          origin: playerOrigin,
          playsinline: 1,
          rel: 0,
        },
        events: {
          onReady: () => setIsReady(true),
          onStateChange: (event) => {
            if (applyingRemoteUpdateRef.current || !window.YT?.PlayerState) {
              return;
            }

            if (event.data === window.YT.PlayerState.ENDED) {
              if (currentQueueItemIdRef.current) {
                onEndedRef.current(currentQueueItemIdRef.current);
              }
              return;
            }

            if (!canSendControlsRef.current) {
              return;
            }

            if (event.data === window.YT.PlayerState.PLAYING) {
              setPlayerError(null);
              onControlRef.current("play", Math.round((playerRef.current?.getCurrentTime() ?? 0) * 1000));
            }

            if (event.data === window.YT.PlayerState.PAUSED) {
              onControlRef.current("pause", Math.round((playerRef.current?.getCurrentTime() ?? 0) * 1000));
            }
          },
          onError: (event) => {
            const message =
              event.data === 2
                ? "YouTube rejected this video ID."
                : event.data === 5
                  ? "This video cannot play in the HTML5 player."
                  : event.data === 100
                    ? "This YouTube video was not found or is private."
                    : event.data === 101 || event.data === 150
                      ? "This video owner does not allow embedded playback."
                      : "YouTube could not load this video.";
            setPlayerError(message);
          },
        },
      });
    });

    return () => {
      isCancelled = true;
      playerRef.current?.destroy();
      playerRef.current = null;
      lastVideoIdRef.current = null;
      setIsReady(false);
      setPlayerError(null);
    };
  }, [playerOrigin, videoId]);

  useEffect(() => {
    const player = playerRef.current;
    if (!player || !isReady || !videoId || lastVideoIdRef.current === videoId) return;

    lastVideoIdRef.current = videoId;
    const startSeconds = playbackState ? targetPositionMs(playbackState) / 1000 : 0;

    applyingRemoteUpdateRef.current = true;
    if (playbackState?.isPlaying) {
      player.loadVideoById(videoId, startSeconds);
    } else {
      player.cueVideoById(videoId, startSeconds);
    }
    window.setTimeout(() => {
      applyingRemoteUpdateRef.current = false;
    }, 500);
  }, [isReady, playbackState, videoId]);

  useEffect(() => {
    const player = playerRef.current;
    if (!player || !isReady || !playbackState || !videoId) return;

    const seconds = targetPositionMs(playbackState) / 1000;
    setSeekSeconds(Math.round(seconds));

    applyingRemoteUpdateRef.current = true;
    player.seekTo(seconds, true);
    if (playbackState.isPlaying) {
      player.playVideo();
    } else {
      player.pauseVideo();
    }

    window.setTimeout(() => {
      applyingRemoteUpdateRef.current = false;
    }, 500);
  }, [isReady, playbackState, videoId]);

  function sendControl(action: PlayerAction, positionMs?: number) {
    if (!canSendControls) return;
    onControl(action, positionMs);
  }

  function handlePlayClick() {
    playerRef.current?.playVideo();
    sendControl("play", Math.round((playerRef.current?.getCurrentTime() ?? 0) * 1000));
  }

  function handlePauseClick() {
    playerRef.current?.pauseVideo();
    sendControl("pause", Math.round((playerRef.current?.getCurrentTime() ?? 0) * 1000));
  }

  function handleSeek(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    playerRef.current?.seekTo(seekSeconds, true);
    sendControl("seek", seekSeconds * 1000);
  }

  return (
    <section className="lt-card">
      <div className="lt-card-header">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="lt-title text-xl">YouTube player</h2>
          <span className="lt-badge-youtube lt-badge">Native controls visible</span>
        </div>
        <p className="lt-copy mt-2 max-w-2xl text-sm leading-6">
          The embedded player streams directly from YouTube. Playback controls sync through the room server.
        </p>
      </div>

      <div className="p-5">
        <div className="aspect-video w-full overflow-hidden rounded-lg bg-black">
          <div ref={mountRef} className="h-full w-full" />
        </div>

        {!videoId ? (
          <div className="lt-state mt-3 p-4 text-center">
            <p className="mx-auto max-w-sm text-sm leading-6">
              Queue a YouTube video to wake the player. It will load here as soon as the room has a current item.
            </p>
          </div>
        ) : null}
        {playerError ? (
          <p className="lt-state-error mt-3 p-3 text-sm" role="alert">
            {playerError}
          </p>
        ) : null}

        <div className="mt-4 grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
          <div>
            <p className="text-sm font-medium text-neutral-100">
              {playbackState
                ? `${playbackState.isPlaying ? "In sync: playing" : "In sync: paused"} at ${formatTime(targetPositionMs(playbackState) / 1000)}`
                : "Waiting for room playback state"}
            </p>
            <p className="lt-copy mt-1 text-xs">
              {hasJoined
                ? "Use resync after reconnecting or if playback feels out of step."
                : "Join the room to enable playback sync."}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="lt-button-secondary text-sm"
              onClick={handlePlayClick}
              disabled={!canSendControls || !videoId}
            >
              Play
            </button>
            <button
              type="button"
              className="lt-button-secondary text-sm"
              onClick={handlePauseClick}
              disabled={!canSendControls || !videoId}
            >
              Pause
            </button>
            <button
              type="button"
              className="lt-button-secondary text-sm"
              onClick={onResync}
              disabled={!hasJoined}
            >
              Resync
            </button>
          </div>
        </div>

        <form onSubmit={handleSeek} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="lt-label flex-1">
            Seek position
            <input
              type="number"
              min={0}
              value={seekSeconds}
              onChange={(event) => setSeekSeconds(Math.max(0, Number(event.target.value) || 0))}
              className="lt-input mt-2 px-3 py-2 text-base"
              disabled={!canSendControls || !videoId}
            />
          </label>
          <button
            type="submit"
            className="lt-button-primary"
            disabled={!canSendControls || !videoId}
          >
            Seek
          </button>
        </form>
      </div>
    </section>
  );
}
