"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useSyncExternalStore } from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import type { Room } from "@listen-together/shared";
import { createRoom } from "../lib/rooms-api";
import { getFirebaseAuth, hasFirebaseConfig } from "../lib/firebase";

interface CreatedRoom {
  room: Room;
  joinUrl: string;
}

function subscribeToUser(onStoreChange: () => void) {
  if (!hasFirebaseConfig()) return () => undefined;
  return onAuthStateChanged(getFirebaseAuth(), () => onStoreChange());
}

function getCurrentUser(): User | null {
  if (!hasFirebaseConfig()) return null;
  return getFirebaseAuth().currentUser;
}

function getServerUser() {
  return null;
}

function buildJoinUrl(roomId: string) {
  if (typeof window === "undefined") return `/room/${roomId}`;
  return new URL(`/room/${roomId}`, window.location.origin).toString();
}

export function CreateRoomPanel() {
  const router = useRouter();
  const firebaseConfigured = hasFirebaseConfig();
  const user = useSyncExternalStore(subscribeToUser, getCurrentUser, getServerUser);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [roomName, setRoomName] = useState("Friday listening room");
  const [isPublicRoom, setIsPublicRoom] = useState(true);
  const [joinCode, setJoinCode] = useState("");
  const [authMode, setAuthMode] = useState<"sign-in" | "create-account">("sign-in");
  const [createdRoom, setCreatedRoom] = useState<CreatedRoom | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isAuthBusy, setIsAuthBusy] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  const createDisabledReason = useMemo(() => {
    if (!firebaseConfigured) return "Firebase is not configured for this environment.";
    if (!user) return "Sign in to create a room.";
    if (!roomName.trim()) return "Name the room before creating it.";
    return null;
  }, [firebaseConfigured, roomName, user]);

  async function handleAuthSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setStatus(null);

    if (!firebaseConfigured) {
      setError("Firebase environment variables are missing.");
      return;
    }

    setIsAuthBusy(true);
    try {
      const auth = getFirebaseAuth();
      if (authMode === "create-account") {
        await createUserWithEmailAndPassword(auth, email, password);
        setStatus("Account created. You can create a room now.");
      } else {
        await signInWithEmailAndPassword(auth, email, password);
        setStatus("Signed in. Room creation is unlocked.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete sign in.");
    } finally {
      setIsAuthBusy(false);
    }
  }

  async function handleCreateRoom(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setStatus(null);

    if (!user) {
      setError("Please sign in before creating a room.");
      return;
    }

    setIsCreating(true);
    try {
      const idToken = await user.getIdToken();
      const result = await createRoom({
        name: roomName.trim(),
        idToken,
        isPublic: isPublicRoom,
        platform: "youtube",
      });
      setCreatedRoom({
        room: result.room,
        joinUrl: result.joinUrl ?? buildJoinUrl(result.room.id),
      });
      setStatus("Room created. Share the link or code below.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the room.");
    } finally {
      setIsCreating(false);
    }
  }

  async function copyJoinLink() {
    if (!createdRoom) return;
    await navigator.clipboard.writeText(createdRoom.joinUrl);
    setStatus("Join link copied.");
  }

  async function handleSignOut() {
    setError(null);
    setStatus(null);
    await signOut(getFirebaseAuth());
  }

  function handleJoinByCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedCode = joinCode.trim();
    if (!trimmedCode) return;
    router.push(`/room/${encodeURIComponent(trimmedCode)}`);
  }

  return (
    <div className="lt-page grid gap-8 px-5 py-8 md:grid-cols-[minmax(0,1fr)_minmax(320px,420px)] md:px-10 lg:px-16">
      <main className="flex flex-col justify-center gap-8">
        <div className="max-w-3xl">
          <p className="lt-eyebrow mb-3">YouTube rooms</p>
          <h1 className="lt-title text-4xl leading-tight md:text-5xl">Listen Together</h1>
          <p className="lt-copy mt-5 max-w-2xl text-lg leading-8">
            Start a synced room as a signed-in host, then share the room code
            with friends. Guests can join from the link without creating an
            account.
          </p>
        </div>

        <form
          onSubmit={handleCreateRoom}
          className="lt-card-raised max-w-2xl p-5"
        >
          <div className="flex flex-col gap-4 sm:flex-row">
            <label className="lt-label flex-1">
              Room name
              <input
                value={roomName}
                onChange={(event) => setRoomName(event.target.value)}
                className="lt-input mt-2 px-3 py-2 text-base"
                maxLength={80}
              />
            </label>
            <label className="lt-button-secondary flex items-center gap-3 self-end text-sm">
              <input
                type="checkbox"
                checked={isPublicRoom}
                onChange={(event) => setIsPublicRoom(event.target.checked)}
                className="h-4 w-4 accent-emerald-500"
              />
              Public
            </label>
            <button
              type="submit"
              disabled={Boolean(createDisabledReason) || isCreating}
              title={createDisabledReason ?? "Create room"}
              className="lt-button-primary self-end"
            >
              {isCreating ? "Creating..." : "Create room"}
            </button>
          </div>
          <p className="lt-copy mt-3 text-sm">
            Platform is YouTube for this phase. Private rooms stay joinable by
            link or code and are hidden from the public list.
          </p>
        </form>

        <div className="flex flex-wrap gap-3">
          <Link href="/rooms" className="lt-button-secondary">
            Browse active rooms
          </Link>
          <a href="#join-by-code" className="lt-button-secondary">
            Join with a code
          </a>
        </div>

        {createdRoom ? (
          <section className="lt-state-success max-w-2xl p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-emerald-50">{createdRoom.room.name}</h2>
                <p className="mt-1 text-sm">
                  Code: <span className="font-mono font-semibold">{createdRoom.room.id}</span>
                </p>
                <p className="mt-2 break-all text-sm">{createdRoom.joinUrl}</p>
              </div>
              <button
                type="button"
                onClick={copyJoinLink}
                className="lt-button-secondary border-emerald-400/60 text-emerald-50"
              >
                Copy link
              </button>
            </div>
            <Link
              href={`/room/${createdRoom.room.id}`}
              className="lt-button-primary mt-4"
            >
              Open room
            </Link>
          </section>
        ) : null}

        {status ? <p className="lt-state-success max-w-2xl p-3 text-sm">{status}</p> : null}
        {error ? <p className="lt-state-error max-w-2xl p-3 text-sm">{error}</p> : null}
      </main>

      <aside className="flex flex-col justify-center gap-5">
        <section id="join-by-code" className="lt-card p-5">
          <h2 className="lt-title text-xl">Join by code</h2>
          <p className="lt-copy mt-2 text-sm leading-6">
            Guests only need a room code and display name. No login is used for
            this path.
          </p>
          <form onSubmit={handleJoinByCode} className="mt-4 flex gap-2">
            <label className="sr-only" htmlFor="join-code">
              Room code
            </label>
            <input
              id="join-code"
              value={joinCode}
              onChange={(event) => setJoinCode(event.target.value)}
              className="lt-input min-w-0 flex-1 px-3 py-2 text-base"
              placeholder="Room code"
            />
            <button type="submit" className="lt-button-primary">
              Join
            </button>
          </form>
        </section>

        <section className="lt-card-soft p-5">
          {user ? (
            <div>
              <p className="lt-copy text-sm">Signed in as</p>
              <p className="mt-1 break-all font-medium text-neutral-50">{user.email}</p>
              <button
                type="button"
                onClick={handleSignOut}
                className="lt-button-secondary mt-5"
              >
                Sign out
              </button>
            </div>
          ) : (
            <form onSubmit={handleAuthSubmit} className="space-y-4">
              <div>
                <h2 className="lt-title text-xl">Host login</h2>
                <p className="lt-copy mt-2 text-sm leading-6">
                  Sign in only when you want to host. Guests can still join
                  from a room link or code.
                </p>
              </div>

              <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-[var(--lt-line-strong)]">
                <button
                  type="button"
                  onClick={() => setAuthMode("sign-in")}
                  className={`px-3 py-2 text-sm font-medium ${
                    authMode === "sign-in"
                      ? "bg-emerald-500 text-neutral-950"
                      : "bg-transparent text-neutral-300"
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode("create-account")}
                  className={`px-3 py-2 text-sm font-medium ${
                    authMode === "create-account"
                      ? "bg-emerald-500 text-neutral-950"
                      : "bg-transparent text-neutral-300"
                  }`}
                >
                  Create account
                </button>
              </div>

              <label className="lt-label block">
                Email
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="lt-input mt-2 px-3 py-2 text-base"
                  autoComplete="email"
                  required
                />
              </label>
              <label className="lt-label block">
                Password
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="lt-input mt-2 px-3 py-2 text-base"
                  autoComplete={authMode === "create-account" ? "new-password" : "current-password"}
                  minLength={6}
                  required
                />
              </label>
              <button
                type="submit"
                disabled={!firebaseConfigured || isAuthBusy}
                title={firebaseConfigured ? "Authenticate host" : "Firebase env vars are missing"}
                className="lt-button-primary w-full"
              >
                {isAuthBusy
                  ? "Working..."
                  : authMode === "create-account"
                    ? "Create account"
                    : "Sign in"}
              </button>
            </form>
          )}
        </section>

        {!firebaseConfigured ? (
          <p className="lt-state-warning p-4 text-sm leading-6">
            Firebase client env vars are missing. Add the `NEXT_PUBLIC_FIREBASE_*`
            values to enable host login locally.
          </p>
        ) : null}
      </aside>
    </div>
  );
}
