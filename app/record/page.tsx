import type { Metadata } from "next";
import { RecordClient } from "@/components/posts/RecordClient";
import { requirePageProfile } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Record",
};

export default async function RecordPage() {
  await requirePageProfile();

  return (
    <main className="space-y-5">
      <div className="space-y-1">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
          Record
        </h1>
        <p className="text-sm leading-relaxed text-muted">
          Upload a short voice clip (max 30s), add an optional photo, and save a
          draft to share now or in the weekly box.
        </p>
      </div>

      <RecordClient />
    </main>
  );
}
