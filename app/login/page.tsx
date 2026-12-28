import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/LoginForm";
import { PitaaraLogoMark } from "@/components/PitaaraArt";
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
    <main className="-mb-20 flex min-h-[calc(100dvh-3rem)] flex-col justify-center gap-6 py-4">
      <header className="flex flex-col items-center gap-3 text-center">
        <PitaaraLogoMark size="md" />
        <div className="space-y-1">
          <h1 className="font-title text-[26px] font-bold tracking-[-0.025em] text-ink">
            Pitaara
          </h1>
          <p className="max-w-[260px] text-sm text-muted">
            Voice notes, photos and weekly memory boxes — heard in everyone&apos;s own language.
          </p>
        </div>
      </header>

      <LoginForm
        initialMode={initialMode}
        initialError={params.error ?? null}
        nextPath={nextPath}
      />
    </main>
  );
}
