import { NextResponse } from "next/server";
import { DEMO_PRIMARY_EMAIL, resetAndSeedDemoData } from "@/lib/demo/seed";
import { createClient } from "@/lib/supabase/server";

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { error } = await supabase.auth.signOut();

  if (error) {
    return NextResponse.json(
      { error: "Could not log out right now. Please try again." },
      { status: 500 }
    );
  }

  // Reset the shared dummy account back to its clean initial state after a demo session
  if (user?.email?.toLowerCase() === DEMO_PRIMARY_EMAIL) {
    try {
      await resetAndSeedDemoData();
    } catch (resetError) {
      console.error("[logout] demo reset failed:", resetError);
    }
  }

  return NextResponse.json({ ok: true, redirect_to: "/login" });
}
