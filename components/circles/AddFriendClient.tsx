"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { ChevronLeftIcon } from "@/components/Icons";
import { Message } from "@/components/Message";
import { AvatarCircle } from "@/components/PitaaraArt";

/**
 * Exact AddFriend screen from pitaara-ui_(1).html wired to real POST /api/circles.
 */
export function AddFriendClient() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const cleaned = username.trim().toLowerCase().replace(/^@/, "");

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    if (!cleaned) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/circles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "direct", username: cleaned }),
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
      setSubmitting(false);
    }
  }

  async function handleShareLink() {
    const url = `${window.location.origin}/login`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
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

        <form onSubmit={handleAdd} className="flex flex-col gap-3">
          <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[#1F1A1D]">
            Search by username
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="priya"
              className="pitaara-input h-[50px] px-[14px]"
            />
          </label>

          {cleaned.length >= 2 ? (
            <div className="pitaara-card overflow-hidden">
              <div className="flex min-h-[68px] items-center gap-3 px-[14px]">
                <AvatarCircle name={cleaned} />
                <div className="min-w-0 flex-1 leading-[1.45]">
                  <div className="truncate font-semibold capitalize text-[#1F1A1D]">
                    {cleaned}
                  </div>
                  <div className="truncate text-[13px] text-[#554D52]">@{cleaned}</div>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="pitaara-btn-primary h-[40px] cursor-pointer rounded-[10px] px-4 text-[14px] font-semibold text-white disabled:opacity-55"
                >
                  {submitting ? "Adding…" : "Add"}
                </button>
              </div>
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
        <BigButton variant="secondary" onClick={handleShareLink}>
          {copied ? "Link copied!" : "Share invite link"}
        </BigButton>
      </div>
    </div>
  );
}
