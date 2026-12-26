import type { Metadata } from "next";
import { BottomNav } from "@/components/BottomNav";
import { SavedClient } from "@/components/posts/SavedClient";
import { requirePageProfile } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Saved",
};

export default async function SavedPage() {
  await requirePageProfile();

  return (
    <>
      <main className="space-y-5">
        <div className="space-y-1">
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
            Saved
          </h1>
          <p className="text-sm leading-relaxed text-muted">
            Keepsake moments you saved to revisit anytime.
          </p>
        </div>

        <SavedClient />
      </main>
      <BottomNav />
    </>
  );
}
