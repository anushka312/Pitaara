import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { friendlyAuthError, safeNextPath } from "@/lib/auth/errors";
import { getPostAuthRedirectPath } from "@/lib/auth/server";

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

  if (!password) {
    return NextResponse.json(
      { error: "Please enter your password." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    return NextResponse.json(
      { error: friendlyAuthError(error, "Could not log in. Please try again.") },
      { status: 401 }
    );
  }

  const defaultPath = await getPostAuthRedirectPath(data.user.id);
  const redirectTo =
    defaultPath === "/onboarding"
      ? nextParam
        ? `/onboarding?next=${encodeURIComponent(nextParam)}`
        : "/onboarding"
      : nextParam ?? "/home";

  return NextResponse.json({
    ok: true,
    redirect_to: redirectTo,
  });
}
