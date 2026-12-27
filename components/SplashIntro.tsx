"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronRightIcon } from "@/components/Icons";

const SPLASH_SEEN_KEY = "pitaara_splash_seen";

const SPLASH_FRAMES = [
  { src: "/splash/01-closed.png", alt: "Closed Pitaara box", ms: 550 },
  { src: "/splash/02-opens.png", alt: "Pitaara box lid opens", ms: 450 },
  { src: "/splash/03-contents.png", alt: "Contents pop out of Pitaara", ms: 450 },
  { src: "/splash/04-confetti.png", alt: "Confetti burst from Pitaara", ms: 450 },
  { src: "/splash/05-final.png", alt: "Pitaara — Good things spill out", ms: 900 },
];

/**
 * Plays Pitaara's signature opening storyboard with sleek story-style progress
 * bars, frosted skip pill, and elevated final CTA tray.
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
  const [frameIndex, setFrameIndex] = useState(0);
  const [readyToAct, setReadyToAct] = useState(false);

  useEffect(() => {
    if (!forceReplay && typeof window !== "undefined") {
      try {
        if (localStorage.getItem(SPLASH_SEEN_KEY) === "1") {
          router.replace(nextHref);
          return;
        }
      } catch {
        // ignore storage errors
      }
    }

    const timers: ReturnType<typeof setTimeout>[] = [];
    let elapsed = 0;

    SPLASH_FRAMES.forEach((_, idx) => {
      if (idx > 0) {
        timers.push(setTimeout(() => setFrameIndex(idx), elapsed));
      }
      elapsed += SPLASH_FRAMES[idx].ms;
    });

    timers.push(
      setTimeout(() => {
        try {
          localStorage.setItem(SPLASH_SEEN_KEY, "1");
        } catch {
          // ignore
        }
        setReadyToAct(true);
        if (isLoggedIn && !forceReplay) {
          router.replace(nextHref);
        }
      }, elapsed)
    );

    return () => {
      timers.forEach(clearTimeout);
    };
  }, [forceReplay, isLoggedIn, nextHref, router]);

  function markSeen() {
    try {
      localStorage.setItem(SPLASH_SEEN_KEY, "1");
    } catch {
      // ignore
    }
  }

  return (
    <main className="relative -mx-5 -mt-5 -mb-32 flex min-h-dvh flex-col items-center justify-end overflow-hidden bg-[#FFF9DC]">
      {/* Story-style progress dashes at top */}
      <div className="pointer-events-none absolute top-4 right-5 left-5 z-20 flex gap-1.5">
        {SPLASH_FRAMES.map((frame, idx) => (
          <span
            key={frame.src}
            className="h-1 flex-1 overflow-hidden rounded-full bg-ink/12"
          >
            <span
              className={`block h-full rounded-full bg-plum transition-all duration-300 ${
                idx <= frameIndex ? "w-full" : "w-0"
              }`}
            />
          </span>
        ))}
      </div>

      {/* Storyboard crossfade stack */}
      <div className="relative h-dvh w-full max-w-[430px]">
        {SPLASH_FRAMES.map((frame, idx) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={frame.src}
            src={frame.src}
            alt={frame.alt}
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
              idx === frameIndex ? "opacity-100" : "opacity-0"
            }`}
          />
        ))}
        {/* Subtle bottom scrim when CTAs appear */}
        <div
          className={`pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#22141A]/30 via-[#22141A]/10 to-transparent transition-opacity duration-500 ${
            readyToAct ? "opacity-100" : "opacity-0"
          }`}
        />
      </div>

      {/* Frosted Skip pill */}
      {!readyToAct ? (
        <Link
          href={nextHref}
          onClick={markSeen}
          className="pitaara-glass absolute top-9 right-5 z-20 inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-bold text-ink shadow-sm transition hover:bg-white active:scale-95"
        >
          <span>Skip</span>
          <ChevronRightIcon className="h-3.5 w-3.5" />
        </Link>
      ) : null}

      {/* Elevated glass CTA tray on final frame */}
      {readyToAct ? (
        <div className="pitaara-glass absolute right-4 bottom-[calc(env(safe-area-inset-bottom)+1.25rem)] left-4 z-20 animate-pitaara-fade-up space-y-2.5 rounded-[28px] p-3.5 shadow-[0_20px_50px_-14px_rgba(34,20,26,0.3)]">
          <Link
            href={nextHref}
            onClick={markSeen}
            className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#AE2261] to-[#8C184C] px-6 text-[15px] font-bold text-white shadow-[0_10px_24px_-10px_rgba(155,29,86,0.6),inset_0_1px_0_rgba(255,255,255,0.22)] transition hover:brightness-105 active:scale-[0.98]"
          >
            <span>{isLoggedIn ? "Continue to Pitaara" : "Get started"}</span>
            <ChevronRightIcon className="h-4 w-4" />
          </Link>
          {!isLoggedIn ? (
            <Link
              href="/login?mode=signup"
              onClick={markSeen}
              className="inline-flex min-h-[48px] w-full items-center justify-center rounded-2xl border border-line-strong bg-white px-6 text-[15px] font-bold text-ink shadow-xs transition hover:bg-surface-warm active:scale-[0.98]"
            >
              Create account
            </Link>
          ) : null}
        </div>
      ) : null}
    </main>
  );
}
