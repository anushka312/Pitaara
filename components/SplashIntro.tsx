"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { PitaaraLogoMark } from "@/components/PitaaraArt";

const SPLASH_SEEN_KEY = "pitaara_splash_seen";

/**
 * Exact Welcome screen from pitaara-ui_(1).html:
 * warm wash bg, 300x306 framed real logo, Bricolage heading, chunky Get started, ghost invite link.
 */
export function SplashIntro({
  nextHref = "/login",
  forceReplay = false,
  isLoggedIn = false,
}: {
  nextHref?: string;
  forceReplay?: boolean;
  isLoggedIn?: boolean;
}) {
  const router = useRouter();
  const [showInviteInput, setShowInviteInput] = useState(false);
  const [inviteCode, setInviteCode] = useState("");

  useEffect(() => {
    if (!forceReplay && typeof window !== "undefined") {
      try {
        if (localStorage.getItem(SPLASH_SEEN_KEY) === "1" && isLoggedIn) {
          router.replace(nextHref);
        }
      } catch {
        // ignore storage errors
      }
    }
  }, [forceReplay, isLoggedIn, nextHref, router]);

  function markSeen() {
    try {
      localStorage.setItem(SPLASH_SEEN_KEY, "1");
    } catch {
      // ignore
    }
  }

  function handleInviteSubmit(e: FormEvent) {
    e.preventDefault();
    const cleaned = inviteCode.trim().replace(/^.*\/join\//i, "").replace(/[^a-zA-Z0-9_-]/g, "");
    if (!cleaned) return;
    markSeen();
    router.push(`/join/${cleaned.toUpperCase()}`);
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <main className="flex min-h-0 flex-1 flex-col justify-center gap-[36px] px-0 pt-6 pb-3">
        <div className="flex justify-center">
          <PitaaraLogoMark size="welcome" framed />
        </div>

        <div className="text-center">
          <h1 className="m-0 text-[28px] font-extrabold leading-[1.25] text-[#1F1A1D]">
            Your family’s week, in words everyone gets
          </h1>
          <p className="mt-2 text-[15px] leading-[1.5] text-[#1F1A1D]/72">
            Share small moments by voice. Open them together.
          </p>
        </div>

        {showInviteInput ? (
          <form onSubmit={handleInviteSubmit} className="flex flex-col gap-2.5">
            <input
              type="text"
              autoFocus
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              placeholder="Paste invite link or code"
              aria-label="Invite link or code"
              className="pitaara-input h-[50px] px-3.5"
            />
            <BigButton type="submit" variant="secondary">
              Open invite
            </BigButton>
          </form>
        ) : null}
      </main>

      <div className="flex flex-none flex-col gap-[10px] pt-3 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
        <Link href={nextHref} onClick={markSeen} className="block">
          <BigButton variant="primary">
            {isLoggedIn ? "Continue to Pitaara" : "Get started"}
          </BigButton>
        </Link>
        <BigButton
          variant="ghost"
          onClick={() => setShowInviteInput((v) => !v)}
          className="text-[#1F1A1D]"
        >
          I have an invite link
        </BigButton>
      </div>
    </div>
  );
}
