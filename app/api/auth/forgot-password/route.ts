import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { friendlyAuthError } from "@/lib/auth/errors";

export async function POST(request: Request) {
  let body: { email?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email || !email.includes("@")) {
    return NextResponse.json(
      { error: "Please enter a valid email address." },
      { status: 400 }
    );
  }

  const { origin } = new URL(request.url);
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });

  if (error) {
    const code = (error.code ?? "").toLowerCase();
    if (
      code === "over_email_send_rate_limit" ||
      code === "over_request_rate_limit" ||
      code === "validation_failed"
    ) {
      return NextResponse.json({ error: friendlyAuthError(error) }, { status: 400 });
    }
    console.error("resetPasswordForEmail error:", error.message);
  }

  // Always return a generic success message so callers cannot probe which emails exist.
  return NextResponse.json({
    ok: true,
    message:
      "If an account exists for that email, we sent a password reset link. Please check your inbox and spam folder.",
  });
}
