import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { USERNAME_PATTERN } from "@/lib/validation";

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

/**
 * GET /api/users/check-username?username=<handle>
 * Checks whether a username is valid and available (case-insensitive) during onboarding
 * or profile editing.
 */
export async function GET(request: Request) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const cleaned = (searchParams.get("username") ?? "")
    .trim()
    .toLowerCase()
    .replace(/^@/, "");

  if (!USERNAME_PATTERN.test(cleaned)) {
    return NextResponse.json(
      {
        available: false,
        username: cleaned,
        error: "Use 3–30 lowercase letters, numbers, or underscores.",
      },
      { status: 200 }
    );
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("users")
      .select("id, auth_id")
      .ilike("username", escapeLikePattern(cleaned))
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error("GET /api/users/check-username error:", error.message);
      return NextResponse.json(
        { error: "Could not check username right now." },
        { status: 500 }
      );
    }

    const available = !data || data.auth_id === auth.user.id;
    return NextResponse.json({
      available,
      username: cleaned,
    });
  } catch (err) {
    console.error("GET /api/users/check-username unexpected error:", err);
    return NextResponse.json(
      { error: "Could not check username right now." },
      { status: 500 }
    );
  }
}
