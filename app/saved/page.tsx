import type { Metadata } from "next";
import { SavedClient } from "@/components/posts/SavedClient";
import { requirePageProfile } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Saved moments",
};

export default async function SavedPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  await requirePageProfile();
  const params = await searchParams;
  const senderFilterId = typeof params.from === "string" ? params.from.trim() : null;

  return (
    <main>
      <SavedClient senderFilterId={senderFilterId} />
    </main>
  );
}
