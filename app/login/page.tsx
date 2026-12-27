import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/LoginForm";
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
    <main className="flex min-h-[calc(100dvh-6rem)] flex-col justify-center gap-2 py-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo.png"
        alt="Pitaara — Good things spill out."
        className="mx-auto h-36 w-36 object-contain"
      />
      <LoginForm
        initialMode={initialMode}
        initialError={params.error ?? null}
        nextPath={nextPath}
      />
    </main>
  );
}
