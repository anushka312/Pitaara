import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { safeNextPath } from "@/lib/auth/errors";
import { getPostAuthRedirectPath } from "@/lib/auth/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
  )
);

/**
 * POST /api/auth/firebase-google
 * Verifies a Firebase Auth ID token using Google's official public JWKS
 * (works on the free Firebase Spark plan — no Cloud Functions or service account JSON needed),
 * then bridges the verified Google email into a real Supabase Auth session cookie.
 */
export async function POST(request: Request) {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  if (!projectId) {
    return NextResponse.json(
      {
        error:
          "Firebase Google login is not configured yet. Set NEXT_PUBLIC_FIREBASE_PROJECT_ID in .env.local.",
      },
      { status: 500 }
    );
  }

  let body: { id_token?: unknown; next?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const idToken = typeof body.id_token === "string" ? body.id_token.trim() : "";
  const nextParam =
    typeof body.next === "string" ? safeNextPath(body.next) : null;

  if (!idToken) {
    return NextResponse.json({ error: "Missing Firebase ID token." }, { status: 400 });
  }

  let verifiedEmail = "";
  let verifiedName = "";
  let verifiedPicture = "";

  try {
    const { payload } = await jwtVerify(idToken, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    });

    if (!payload.sub || typeof payload.sub !== "string") {
      return NextResponse.json({ error: "Invalid Firebase token subject." }, { status: 401 });
    }
    if (payload.email_verified !== true) {
      return NextResponse.json(
        { error: "Please use a verified Google email address." },
        { status: 403 }
      );
    }

    verifiedEmail =
      typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
    verifiedName = typeof payload.name === "string" ? payload.name.trim() : "";
    verifiedPicture = typeof payload.picture === "string" ? payload.picture.trim() : "";
  } catch (err) {
    console.error("[firebase-google] token verification failed:", err);
    return NextResponse.json(
      { error: "Could not verify Google sign-in token. Please try again." },
      { status: 401 }
    );
  }

  if (!verifiedEmail || !verifiedEmail.includes("@")) {
    return NextResponse.json(
      { error: "Google account did not provide a valid email address." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();

  // Ensure the Supabase Auth user exists for this verified Google email
  let linkResult = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: verifiedEmail,
  });

  if (linkResult.error) {
    const createRes = await admin.auth.admin.createUser({
      email: verifiedEmail,
      email_confirm: true,
      password: randomBytes(24).toString("base64url"),
      user_metadata: {
        ...(verifiedName ? { full_name: verifiedName, name: verifiedName } : {}),
        ...(verifiedPicture ? { avatar_url: verifiedPicture } : {}),
        auth_provider: "firebase_google",
      },
    });

    if (
      createRes.error &&
      !createRes.error.message.toLowerCase().includes("already")
    ) {
      console.error("[firebase-google] createUser failed:", createRes.error.message);
      return NextResponse.json(
        { error: "Could not create your account right now. Please try again." },
        { status: 500 }
      );
    }

    linkResult = await admin.auth.admin.generateLink({
      type: "magiclink",
      email: verifiedEmail,
    });
  }

  const hashedToken = linkResult.data?.properties?.hashed_token;
  if (linkResult.error || !hashedToken) {
    console.error(
      "[firebase-google] generateLink failed:",
      linkResult.error?.message || "missing hashed_token"
    );
    return NextResponse.json(
      { error: "Could not complete Google sign-in. Please try again." },
      { status: 500 }
    );
  }

  // Exchange the one-time token hash for a real Supabase SSR session cookie
  const supabase = await createClient();
  const { data: otpData, error: otpError } = await supabase.auth.verifyOtp({
    token_hash: hashedToken,
    type: "email",
  });

  if (otpError || !otpData.user) {
    console.error(
      "[firebase-google] verifyOtp failed:",
      otpError?.message || "missing user"
    );
    return NextResponse.json(
      { error: "Could not start your session. Please try again." },
      { status: 401 }
    );
  }

  const defaultPath = await getPostAuthRedirectPath(otpData.user.id);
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
