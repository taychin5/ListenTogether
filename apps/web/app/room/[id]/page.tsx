// Room view — hosts the YouTube IFrame player (Phase 1), chat, presence, queue.
// TODO(tasks/05-youtube-sync.md): mount YouTube IFrame Player API here.
// TODO(tasks/04-open-text-chat.md): mount chat panel wired to lib/ws-client.ts.
// TODO(tasks/06-shared-queue.md): mount queue panel.

export default function RoomPage({ params }: { params: { id: string } }) {
  return (
    <main className="mx-auto max-w-4xl p-8">
      <h1 className="mb-2 text-2xl font-semibold">Room {params.id}</h1>
      <p className="text-neutral-500">Player, chat, and queue land here — see tasks/05, /04, /06.</p>
    </main>
  );
}
