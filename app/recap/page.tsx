import type { Metadata } from "next";
import { BottomNav } from "@/components/BottomNav";
import { RecapClient } from "@/components/recap/RecapClient";
import { requirePageProfile } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Weekly box",
};

export default async function RecapPage() {
  await requirePageProfile();

  return (
    <>
      <main className="space-y-5">
        <div className="space-y-1">
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
            Weekly box
          </h1>
          <p className="text-sm leading-relaxed text-muted">
            Moments kept aside stay sealed until each circle&apos;s scheduled
            day and time — no cron job needed.
          </p>
        </div>

        <RecapClient />
      </main>
      <BottomNav />
    </>
  );
}
