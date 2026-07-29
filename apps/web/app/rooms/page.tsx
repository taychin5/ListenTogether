// Public room list — spec.md P0 "Public room list".
// TODO(tasks/03-public-room-list.md): fetch real rooms from ws-server's room
// store (via an HTTP endpoint) instead of this placeholder.

export default function RoomsPage() {
  return (
    <main className="mx-auto max-w-2xl p-8">
      <h1 className="mb-4 text-2xl font-semibold">Active rooms</h1>
      <p className="text-neutral-500">No rooms yet — this list is wired up in tasks/03-public-room-list.md.</p>
    </main>
  );
}
