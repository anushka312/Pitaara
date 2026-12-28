import { NextResponse } from "next/server";
import { DEMO_PRIMARY_EMAIL, resetAndSeedDemoData } from "@/lib/demo/seed";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * GET /demo
 * Automatically resets & re-seeds the dummy demo accounts/conversations
 * (pass ?reset=0 to resume without resetting), signs the visitor into the
 * primary demo account via a real Supabase SSR session cookie, and redirects
 * to /home.
 */
export async function GET(request: Request) {
  const { origin, searchParams } = new URL(request.url);
  const shouldReset = searchParams.get("reset") !== "0";

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const message = encodeURIComponent(
      "Demo mode needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY configured."
    );
    return NextResponse.redirect(`${origin}/login?error=${message}`);
  }

  const admin = createAdminClient();

  try {
    if (shouldReset) {
      await resetAndSeedDemoData(admin);
    }
  } catch (err) {
    console.error("[demo] resetAndSeedDemoData failed:", err);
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
