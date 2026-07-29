import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center gap-6 p-8 text-center">
      <h1 className="text-3xl font-semibold">Listen Together</h1>
      <p className="text-neutral-600">
        Create a room to listen in sync with friends, or join one that&apos;s already going.
      </p>
      <div className="flex gap-4">
        {/* TODO(tasks/01-room-creation-and-join.md): gate this behind login */}
        <Link href="/rooms" className="rounded bg-black px-4 py-2 text-white">
          Browse rooms
        </Link>
      </div>
    </main>
  );
}
