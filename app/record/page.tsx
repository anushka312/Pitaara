import type { Metadata } from "next";
import { RecordClient } from "@/components/posts/RecordClient";
import { requirePageProfile } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Record",
};

export default async function RecordPage() {
  await requirePageProfile();

  return (
    <main className="space-y-5 pt-1 animate-pitaara-fade-up">
      <div className="space-y-1">
        <h1 className="font-title text-[2rem] font-extrabold tracking-[-0.03em] text-ink">
          Record
        </h1>
        <p className="text-sm font-medium leading-relaxed text-muted">
          Upload a short voice clip (max 30s), add an optional photo, and save a
          draft to share now or in the weekly box.
        </p>
      </div>

      <RecordClient />
    </main>
  );
}
