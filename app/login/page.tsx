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
    if (defaultPath === "/onboarding") {
      redirect(
        nextPath ? `/onboarding?next=${encodeURIComponent(nextPath)}` : "/onboarding"
      );
    }
    redirect(nextPath ?? "/home");
  }

  const initialMode = params.mode === "signup" ? "signup" : "login";

  return (
    <LoginForm
      initialMode={initialMode}
      initialError={params.error ?? null}
      nextPath={nextPath}
    />
  );
}
