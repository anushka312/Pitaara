"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const SPLASH_SEEN_KEY = "pitaara_splash_seen";

const SPLASH_FRAMES = [
  { src: "/splash/01-closed.png", alt: "Closed Pitaara box", ms: 550 },
  { src: "/splash/02-opens.png", alt: "Pitaara box lid opens", ms: 450 },
  { src: "/splash/03-contents.png", alt: "Contents pop out of Pitaara", ms: 450 },
  { src: "/splash/04-confetti.png", alt: "Confetti burst from Pitaara", ms: 450 },
  { src: "/splash/05-final.png", alt: "Pitaara — Good things spill out", ms: 900 },
];

/**
 * Plays the exact uploaded Pitaara opening storyboard frames automatically
 * when opening the app for the first time (or when ?replay=1 is passed).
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
    // If returning visitor (already seen splash) and not forcing replay, redirect right away.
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

    SPLASH_FRAMES.forEach((frame, idx) => {
      if (idx > 0) {
        timers.push(setTimeout(() => setFrameIndex(idx), elapsed));
      }
      elapsed += frame.ms;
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
    <main className="relative -mx-4 -mt-6 flex min-h-dvh flex-col items-center justify-end overflow-hidden bg-cream">
      {/* Exact storyboard frames stacked cleanly for zero-flash crossfade */}
      <div className="relative h-dvh w-full max-w-[390px]">
        {SPLASH_FRAMES.map((frame, idx) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={frame.src}
            src={frame.src}
            alt={frame.alt}
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-250 ${
              idx === frameIndex ? "opacity-100" : "opacity-0"
            }`}
          />
        ))}
      </div>

      {/* Skip button during playback */}
      {!readyToAct ? (
        <Link
          href={nextHref}
          onClick={markSeen}
          className="absolute top-6 right-5 z-20 rounded-full bg-white/85 px-4 py-1.5 text-xs font-bold text-plum shadow-sm backdrop-blur"
        >
          Skip
        </Link>
      ) : null}

      {/* Actions appear smoothly on final frame */}
      {readyToAct ? (
        <div className="absolute right-6 bottom-10 left-6 z-20 animate-pitaara-fade-up space-y-2.5">
          <Link
            href={nextHref}
            onClick={markSeen}
            className="inline-flex min-h-[54px] w-full items-center justify-center rounded-full bg-plum px-6 text-base font-bold text-white shadow-md transition active:scale-[0.98] hover:bg-plum-hover"
          >
            {isLoggedIn ? "Continue to Pitaara" : "Get started"}
          </Link>
          {!isLoggedIn ? (
            <Link
              href="/login?mode=signup"
              onClick={markSeen}
              className="inline-flex min-h-[50px] w-full items-center justify-center rounded-full border-2 border-plum bg-white px-6 text-base font-bold text-plum shadow-sm"
            >
              Create account
            </Link>
          ) : null}
        </div>
      ) : null}
    </main>
  );
}
