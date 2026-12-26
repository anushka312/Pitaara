import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/LoginForm";
import { safeNextPath } from "@/lib/auth/errors";
import {
  getAuthenticatedContext,
  getPostAuthRedirectPath,
} from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Log in",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const params = await searchParams;
  const nextPath = safeNextPath(params.next);

  const { user } = await getAuthenticatedContext();
  if (user) {
    const defaultPath = await getPostAuthRedirectPath(user.id);
    if (defaultPath === "/onboarding") {
      redirect(
        nextPath
          ? `/onboarding?next=${encodeURIComponent(nextPath)}`
          : "/onboarding"
      );
    }
    redirect(nextPath ?? "/home");
  }

  return (
    <main className="space-y-6">
      <div className="space-y-2">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
          Welcome to Pitaara
        </h1>
        <p className="text-sm leading-relaxed text-muted">
          Log in or create an account to share voice, text, and photo moments
          with family and friends.
        </p>
      </div>

      <LoginForm
        initialError={params.error ?? null}
        nextPath={nextPath}
      />
    </main>
  );
}
