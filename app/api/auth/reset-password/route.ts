import { NextResponse } from "next/server";
import { MIN_PASSWORD_LENGTH, friendlyAuthError } from "@/lib/auth/errors";
import { getPostAuthRedirectPath, requireApiAuth } from "@/lib/auth/server";

export async function POST(request: Request) {
  const auth = await requireApiAuth();
  if (!auth.ok) {
    return NextResponse.json(
      { error: "Your reset link has expired. Please request a new password reset email." },
      { status: 401 }
    );
  }

  let body: { password?: unknown; confirmPassword?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const password = typeof body.password === "string" ? body.password : "";
  const confirmPassword =
    typeof body.confirmPassword === "string" ? body.confirmPassword : password;

  if (password.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json(
      { error: `Please choose a password with at least ${MIN_PASSWORD_LENGTH} characters.` },
      { status: 400 }
    );
  }

  if (password !== confirmPassword) {
    return NextResponse.json(
      { error: "Passwords do not match. Please type the same password twice." },
      { status: 400 }
    );
  }

  const { error } = await auth.supabase.auth.updateUser({ password });
  if (error) {
    return NextResponse.json({ error: friendlyAuthError(error) }, { status: 400 });
  }

  const redirectTo = await getPostAuthRedirectPath(auth.user.id);
  return NextResponse.json({
    ok: true,
    message: "Your password has been updated.",
    redirect_to: redirectTo,
  });
}
