import { NextResponse } from "next/server";
import {
  DEMO_PRIMARY_EMAIL,
  ensureDemoSetup,
  resetAndSeedDemoData,
} from "@/lib/demo/seed";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * GET /demo
 * Ensures the 4 demo people and their empty circles exist (preserving any
 * messages, saves, and profile pics you added), signs in as the primary
 * demo account via a real Supabase SSR session cookie, and redirects to /home.
 *
 * Pass ?reset=1 if you explicitly want to wipe demo posts/saves/circles back
 * to the 4 empty people & circles.
 */
export async function GET(request: Request) {
  const { origin, searchParams } = new URL(request.url);
  const shouldReset = searchParams.get("reset") === "1";

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const message = encodeURIComponent(
      "Demo mode needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY configured."
    );
    return NextResponse.redirect(`${origin}/login?error=${message}`);
  }

  const admin = createAdminClient();

  try {
    if (shouldReset) {
      await resetAndSeedDemoData(admin, origin);
    } else {
      await ensureDemoSetup(admin, origin);
    }
  } catch (err) {
    console.error("[demo] setup failed:", err);
    const message = encodeURIComponent(
      "Could not prepare the demo account right now. Please try again."
    );
    return NextResponse.redirect(`${origin}/login?error=${message}`);
  }

  const linkResult = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: DEMO_PRIMARY_EMAIL,
  });

  const hashedToken = linkResult.data?.properties?.hashed_token;
  if (linkResult.error || !hashedToken) {
    console.error("[demo] generateLink failed:", linkResult.error?.message);
    const message = encodeURIComponent("Could not start demo session. Please try again.");
    return NextResponse.redirect(`${origin}/login?error=${message}`);
  }

  const supabase = await createClient();
  const { data: otpData, error: otpError } = await supabase.auth.verifyOtp({
    token_hash: hashedToken,
    type: "email",
  });

  if (otpError || !otpData.user) {
    console.error("[demo] verifyOtp failed:", otpError?.message);
    const message = encodeURIComponent("Could not verify demo session. Please try again.");
    return NextResponse.redirect(`${origin}/login?error=${message}`);
  }

  return NextResponse.redirect(`${origin}/home`);
}
