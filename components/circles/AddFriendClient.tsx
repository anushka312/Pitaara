"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { ChevronLeftIcon } from "@/components/Icons";
import { Message } from "@/components/Message";
import { AvatarCircle } from "@/components/PitaaraArt";
import { useProfileSheet } from "@/components/profile/ProfileProvider";
import { shareOrCopyInvite } from "@/lib/share";

interface UserSearchResult {
  id: string;
  username: string;
  name: string;
  photo_url: string | null;
}

/**
 * AddFriend screen wired to real GET /api/users/search + POST /api/circles,
 * with personal invite link sharing via Web Share API / clipboard fallback.
 */
export function AddFriendClient({
  myUsername = "",
  myName = "",
  initialQuery = "",
}: {
  myUsername?: string;
  myName?: string;
  initialQuery?: string;
}) {
  const router = useRouter();
  const { openProfile } = useProfileSheet();
  const [username, setUsername] = useState(initialQuery);
  const [results, setResults] = useState<UserSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [addingUsername, setAddingUsername] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shareStatus, setShareStatus] = useState<string | null>(null);

  const cleaned = username.trim().toLowerCase().replace(/^@/, "");

  useEffect(() => {
    if (cleaned.length < 2) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const res = await fetch(`/api/users/search?q=${encodeURIComponent(cleaned)}`);
        const data = (await res.json()) as {
          users?: UserSearchResult[];
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok) {
          setResults([]);
          setSearchError(data.error ?? "Could not search users right now.");
          return;
        }
        setResults(data.users ?? []);
      } catch {
        if (!cancelled) {
          setResults([]);
          setSearchError("Could not reach the server. Please try again.");
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [cleaned]);

  const visibleResults = cleaned.length < 2 ? [] : results;
  const visibleSearchError = cleaned.length < 2 ? null : searchError;

  async function startDirectChat(targetUsername: string) {
    setError(null);
    setAddingUsername(targetUsername);
    try {
      const res = await fetch("/api/circles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "direct", username: targetUsername }),
      });
      const data = (await res.json()) as {
        error?: string;
        circle?: { id: string };
      };
      if (!res.ok) {
        setError(data.error ?? "Could not add this person.");
        return;
      }
      if (data.circle?.id) {
        router.push(`/chat/${data.circle.id}`);
      } else {
        router.push("/people");
      }
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setAddingUsername(null);
    }
  }

  async function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    if (!cleaned) return;
    const exactMatch = visibleResults.find(
      (u) => u.username.toLowerCase() === cleaned
    );
    await startDirectChat(exactMatch ? exactMatch.username : cleaned);
  }

  async function handleShareLink() {
    const nextTarget = myUsername
      ? `/add-friend?u=${encodeURIComponent(myUsername)}`
      : "/add-friend";
    const url = `${window.location.origin}/login?next=${encodeURIComponent(nextTarget)}`;
    const outcome = await shareOrCopyInvite({
      title: "Join me on Pitaara",
      text: myName
        ? `${myName} (@${myUsername}) invited you to share voice moments on Pitaara.`
        : "Join me on Pitaara to share voice moments in our own languages.",
      url,
    });
    if (outcome === "shared") {
      setShareStatus("Invite sent!");
    } else if (outcome === "copied") {
      setShareStatus("Invite link copied!");
    } else {
      setShareStatus(`Copy this link: ${url}`);
    }
    setTimeout(() => setShareStatus(null), 2600);
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-[72px] flex-none items-center gap-3">
        <Link
          href="/people"
          aria-label="Back"
          className="flex h-[44px] w-[44px] flex-none items-center justify-center rounded-full border border-[#F1E6D6] bg-white text-[#1F1A1D]"
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </Link>
        <h1 className="m-0 flex-1 text-[18px] font-extrabold text-[#1F1A1D]">
          Add a person
        </h1>
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-3 pt-1 pb-3">
        {error ? <Message tone="error">{error}</Message> : null}
        {visibleSearchError ? <Message tone="error">{visibleSearchError}</Message> : null}
        {shareStatus ? <Message tone="success">{shareStatus}</Message> : null}

        <form onSubmit={handleFormSubmit} className="flex flex-col gap-3">
          <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[#1F1A1D]">
            Search by name or username
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="priya"
              autoCapitalize="none"
              autoCorrect="off"
              className="pitaara-input h-[50px] px-[14px]"
            />
          </label>

          {cleaned.length >= 2 && searching ? (
            <div className="pitaara-card px-[14px] py-4 text-center text-[13px] text-[#554D52]">
              Searching…
            </div>
          ) : visibleResults.length > 0 ? (
            <div className="pitaara-card overflow-hidden">
              {visibleResults.map((person, idx) => (
                <div
                  key={person.id}
                  className={`flex min-h-[68px] items-center gap-3 px-[14px] ${
                    idx > 0 ? "border-t border-[#F1E6D6]" : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => openProfile(person.username)}
                    aria-label={`Open ${person.name}’s profile`}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 border-0 bg-transparent p-0 text-left"
                  >
                    <AvatarCircle name={person.name} photoUrl={person.photo_url} />
                    <div className="min-w-0 flex-1 leading-[1.45]">
                      <div className="truncate font-semibold text-[#1F1A1D]">
                        {person.name}
                      </div>
                      <div className="truncate text-[13px] text-[#554D52]">
                        @{person.username}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    disabled={addingUsername === person.username}
                    onClick={() => void startDirectChat(person.username)}
                    className="pitaara-btn-primary h-[40px] cursor-pointer rounded-[10px] px-4 text-[14px] font-semibold text-white disabled:opacity-55"
                  >
                    {addingUsername === person.username ? "Adding…" : "Add"}
                  </button>
                </div>
              ))}
            </div>
          ) : cleaned.length >= 2 && !visibleSearchError ? (
            <div className="pitaara-card px-[14px] py-4 text-center text-[13px] text-[#554D52]">
              No account found for “{cleaned}”. Share your invite link below so they can join.
            </div>
          ) : null}
        </form>

        <div className="flex flex-1 items-center justify-center">
          <div className="text-center">
            <h1 className="m-0 text-[28px] font-extrabold leading-[1.25] text-[#1F1A1D]">
              No family needed
            </h1>
            <p className="mt-2 text-[15px] leading-[1.5] text-[#1F1A1D]/72">
              Two people can chat, reply and share a weekly box.
            </p>
          </div>
        </div>
      </main>

      <div className="flex flex-none flex-col gap-[10px] pt-3 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
        <BigButton variant="secondary" onClick={() => void handleShareLink()}>
          Share invite link
        </BigButton>
      </div>
    </div>
  );
}
