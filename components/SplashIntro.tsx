"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { PitaaraLogoMark } from "@/components/PitaaraArt";

const SPLASH_SEEN_KEY = "pitaara_splash_seen";

/**
 * Calm welcome/opening screen using the real logo file from public/logo.png
 * (no confetti, no doodles, no handwritten fonts, no gradients).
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
  const [ready, setReady] = useState(false);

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

    const timer = setTimeout(() => {
      try {
        localStorage.setItem(SPLASH_SEEN_KEY, "1");
      } catch {
        // ignore
      }
      setReady(true);
      if (isLoggedIn && !forceReplay) {
        router.replace(nextHref);
      }
    }, 900);

    return () => clearTimeout(timer);
  }, [forceReplay, isLoggedIn, nextHref, router]);

  function markSeen() {
    try {
      localStorage.setItem(SPLASH_SEEN_KEY, "1");
    } catch {
      // ignore
    }
  }

  return (
    <main className="-mx-5 -mt-6 -mb-28 flex min-h-dvh flex-col justify-between bg-bg px-5 pt-6 pb-[calc(env(safe-area-inset-bottom)+1.75rem)]">
      <div className="flex justify-end">
        {!ready ? (
          <Link
            href={nextHref}
            onClick={markSeen}
            className="rounded-[12px] border border-line bg-surface px-3.5 py-1.5 text-xs font-bold text-ink"
          >
            Skip
          </Link>
        ) : (
          <span className="h-7" aria-hidden="true" />
        )}
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-7 text-center">
        <PitaaraLogoMark size="lg" className="h-64 w-64 animate-pitaara-logo-open" />
        <div className="space-y-2">
          <h1 className="font-title text-[30px] font-bold leading-[1.15] tracking-[-0.025em] text-ink">
            Good things spill out.
          </h1>
          <p className="mx-auto max-w-[260px] text-[15px] leading-relaxed text-muted">
            Voice notes, photos and a weekly box — heard in everyone&apos;s own language.
          </p>
        </div>
      </div>

      <div className={`space-y-2.5 transition-opacity duration-300 ${ready ? "opacity-100" : "opacity-0"}`}>
        <Link href={nextHref} onClick={markSeen} className="block">
          <BigButton variant="primary">
            {isLoggedIn ? "Continue to Pitaara" : "Get started"}
          </BigButton>
        </Link>
        {!isLoggedIn ? (
          <Link href="/login?mode=signup" onClick={markSeen} className="block">
            <BigButton variant="secondary">Create account</BigButton>
          </Link>
        ) : null}
      </div>
    </main>
  );
}
