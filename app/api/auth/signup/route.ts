import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  MIN_PASSWORD_LENGTH,
  friendlyAuthError,
  safeNextPath,
} from "@/lib/auth/errors";

export async function POST(request: Request) {
  let body: { email?: unknown; password?: unknown; next?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const nextParam =
    typeof body.next === "string" ? safeNextPath(body.next) : null;

  if (!email || !email.includes("@")) {
    return NextResponse.json(
      { error: "Please enter a valid email address." },
      { status: 400 }
    );
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json(
      { error: `Please choose a password with at least ${MIN_PASSWORD_LENGTH} characters.` },
      { status: 400 }
    );
  }

  const { origin } = new URL(request.url);
  const callbackUrl = nextParam
    ? `${origin}/auth/callback?next=${encodeURIComponent(nextParam)}`
    : `${origin}/auth/callback`;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: callbackUrl,
    },
  });

  if (error) {
    const status =
      error.code === "user_already_exists" ||
      error.message.toLowerCase().includes("already registered")
        ? 409
        : 400;
    return NextResponse.json({ error: friendlyAuthError(error) }, { status });
  }

  // With email confirmation enabled, Supabase returns identities: [] when the email already exists.
  if (
    data.user &&
    Array.isArray(data.user.identities) &&
    data.user.identities.length === 0
  ) {
    return NextResponse.json(
      {
        error:
          "This email is already registered. Try logging in or use Forgot password.",
      },
      { status: 409 }
    );
  }

  if (!data.session) {
    return NextResponse.json({
      ok: true,
      needs_confirmation: true,
      message:
        "Almost there! We sent a confirmation link to your email. Open it to verify your account, then log in.",
    });
  }

  return NextResponse.json({
    ok: true,
    needs_confirmation: false,
    redirect_to: nextParam
      ? `/onboarding?next=${encodeURIComponent(nextParam)}`
      : "/onboarding",
  });
}
