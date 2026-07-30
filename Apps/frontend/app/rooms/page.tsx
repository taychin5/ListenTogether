"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { listPublicRooms, type PublicRoomSummary } from "../../lib/rooms-api";

const ROOM_LIST_POLL_MS = 5000;

function platformLabel(platform: PublicRoomSummary["platform"]) {
  return platform === "spotify" ? "Spotify" : "YouTube";
}

function hostLabel(hostId: string) {
  return hostId.length > 12 ? `${hostId.slice(0, 12)}...` : hostId;
}

export default function RoomsPage() {
  const [rooms, setRooms] = useState<PublicRoomSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function refreshRooms() {
      try {
        const nextRooms = await listPublicRooms();
        if (!isMounted) return;
        setRooms(nextRooms);
        setLastUpdatedAt(new Date());
        setError(null);
      } catch (err) {
        if (!isMounted) return;
        setError(err instanceof Error ? err.message : "Could not load rooms.");
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    void refreshRooms();
    const intervalId = window.setInterval(refreshRooms, ROOM_LIST_POLL_MS);

    return () => {
      isMounted = false;
      window.clearInterval(intervalId);
    };
  }, []);

  const sortedRooms = useMemo(
    () =>
      [...rooms]
        .filter((room) => room.isPublic)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [rooms],
  );

  return (
    <main className="lt-page mx-auto flex w-full max-w-5xl flex-col gap-6 px-5 py-8 md:px-8">
      <header className="flex flex-col gap-4 border-b border-[var(--lt-line)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="lt-eyebrow">Public sessions</p>
          <h1 className="lt-title mt-2 text-3xl">Active rooms</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {lastUpdatedAt ? (
            <p className="lt-copy text-sm">
              Updated {lastUpdatedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </p>
          ) : null}
          <Link href="/" className="lt-button-secondary text-sm">
            Create room
          </Link>
        </div>
      </header>

      {error ? (
        <div className="lt-state-error p-4 text-sm" role="alert">
          {error}
        </div>
      ) : null}

      {isLoading ? (
        <p className="lt-state p-5 text-sm">Loading active rooms...</p>
      ) : sortedRooms.length === 0 ? (
        <section className="lt-card-soft p-6">
          <h2 className="lt-title text-lg">No public rooms yet</h2>
          <p className="lt-copy mt-2 text-sm leading-6">
            Public rooms appear here while they are active. Private rooms can
            still be joined from their shared link or code.
          </p>
          <Link href="/" className="lt-button-primary mt-4">
            Start a room
          </Link>
        </section>
      ) : (
        <section className="space-y-3">
          {sortedRooms.map((room) => (
            <article
              key={room.id}
              className="lt-card grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="lt-title truncate text-lg">{room.name}</h2>
                  <span className="lt-badge-youtube lt-badge">
                    {platformLabel(room.platform)}
                  </span>
                </div>
                <p className="lt-copy mt-2 text-sm">
                  Host <span className="font-mono text-neutral-200">{hostLabel(room.hostId)}</span>
                </p>
              </div>

              <div className="flex items-center justify-between gap-4 sm:justify-end">
                <p className="lt-badge whitespace-nowrap">
                  {room.participantCount}{" "}
                  {room.participantCount === 1 ? "participant" : "participants"}
                </p>
                <Link
                  href={`/room/${room.id}`}
                  className="lt-button-primary text-sm"
                >
                  Join
                </Link>
              </div>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
