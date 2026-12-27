import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/LoginForm";
import { PitaaraLogo } from "@/components/PitaaraArt";
import { safeNextPath } from "@/lib/auth/errors";
import { getAuthenticatedContext, getPostAuthRedirectPath } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Login",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string; mode?: string }>;
}) {
  const params = await searchParams;
  const nextPath = safeNextPath(params.next);
  const { user } = await getAuthenticatedContext();

  if (user) {
    const defaultPath = await getPostAuthRedirectPath(user.id);
    redirect(defaultPath === "/onboarding" ? "/onboarding" : nextPath ?? "/home");
  }

  const initialMode = params.mode === "signup" ? "signup" : "login";

  return (
    <main className="relative -mb-24 flex min-h-[calc(100dvh-2.5rem)] flex-col justify-between py-6">
      {/* Ambient warm editorial light pools */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 -right-14 h-56 w-56 rounded-full bg-marigold-light/35 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-40 -left-16 h-52 w-52 rounded-full bg-peach/30 blur-3xl"
      />

      {/* Brand hero header */}
      <header className="relative z-10 flex flex-col items-center text-center animate-pitaara-fade-up">
        <div className="relative mb-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.png"
            alt="Pitaara — Good things spill out."
            className="mx-auto h-32 w-32 object-contain drop-shadow-[0_12px_20px_rgba(155,29,86,0.14)] animate-pitaara-float"
          />
        </div>
        <PitaaraLogo size="md" className="-mt-3" />
        <p className="mt-1.5 max-w-[260px] text-[13.5px] font-medium leading-snug text-muted">
          Voice notes, photos &amp; weekly memory boxes — heard in everyone&apos;s own language.
        </p>
      </header>

      {/* Main auth form */}
      <div className="relative z-10 my-5">
        <LoginForm
          initialMode={initialMode}
          initialError={params.error ?? null}
          nextPath={nextPath}
        />
      </div>

      {/* Subtle footer note */}
      <footer className="relative z-10 text-center text-[11.5px] font-medium text-subtle">
        Made for close circles, family &amp; friends
      </footer>
    </main>
  );
}
