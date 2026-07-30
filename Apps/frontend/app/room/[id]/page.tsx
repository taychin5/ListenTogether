// Room view — hosts the YouTube IFrame player (Phase 1), chat, presence, queue.

import { AnonymousJoinPanel } from "./anonymous-join-panel";

export default function RoomPage({ params }: { params: { id: string } }) {
  return (
    <main className="lt-page mx-auto max-w-5xl p-5 md:p-8">
      <div className="mb-6">
        <p className="lt-eyebrow">Room code</p>
        <h1 className="lt-title mt-2 break-all text-3xl">{params.id}</h1>
        <p className="lt-copy mt-3 max-w-2xl">
          Watch together, add YouTube videos to the shared queue, resync playback,
          and chat as a guest.
        </p>
      </div>
      <AnonymousJoinPanel roomId={params.id} />
    </main>
  );
}
