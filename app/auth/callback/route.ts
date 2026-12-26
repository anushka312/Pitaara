import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { friendlyAuthError, safeNextPath } from "@/lib/auth/errors";
import { getPostAuthRedirectPath } from "@/lib/auth/server";

/**
 * Handles PKCE redirects from Google OAuth, email confirmation links,
 * and password reset links.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const nextParam = safeNextPath(searchParams.get("next"));
  const oauthError = searchParams.get("error_description") ?? searchParams.get("error");

  if (oauthError) {
    const message = encodeURIComponent(friendlyAuthError({ message: oauthError }));
    return NextResponse.redirect(`${origin}/login?error=${message}`);
  }

  if (!code) {
    const message = encodeURIComponent(
      "Missing sign-in code. Please try logging in again."
    );
    return NextResponse.redirect(`${origin}/login?error=${message}`);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    const message = encodeURIComponent(
      friendlyAuthError(error, "Could not complete sign-in. Please try again.")
    );
    return NextResponse.redirect(`${origin}/login?error=${message}`);
  }

  if (nextParam === "/reset-password") {
    return NextResponse.redirect(`${origin}/reset-password`);
  }

  const defaultPath = await getPostAuthRedirectPath(data.user.id);

  if (defaultPath === "/onboarding") {
    const onboardingUrl = nextParam
      ? `${origin}/onboarding?next=${encodeURIComponent(nextParam)}`
      : `${origin}/onboarding`;
    return NextResponse.redirect(onboardingUrl);
  }

  return NextResponse.redirect(`${origin}${nextParam ?? "/home"}`);
}
