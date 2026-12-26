import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { friendlyAuthError, safeNextPath } from "@/lib/auth/errors";
import { getPostAuthRedirectPath } from "@/lib/auth/server";

const ALLOWED_TYPES = new Set<EmailOtpType>([
  "email",
  "signup",
  "recovery",
  "email_change",
]);

/**
 * Handles token_hash links if custom Supabase email templates are configured.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const nextParam = safeNextPath(searchParams.get("next"));

  if (!tokenHash || !type || !ALLOWED_TYPES.has(type)) {
    const message = encodeURIComponent(
      "This confirmation link is invalid. Please request a new one."
    );
    return NextResponse.redirect(`${origin}/login?error=${message}`);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({
    type,
    token_hash: tokenHash,
  });

  if (error || !data.user) {
    const message = encodeURIComponent(
      friendlyAuthError(
        error,
        "This link has expired or was already used. Please request a new one."
      )
    );
    return NextResponse.redirect(`${origin}/login?error=${message}`);
  }

  if (type === "recovery" || nextParam === "/reset-password") {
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
