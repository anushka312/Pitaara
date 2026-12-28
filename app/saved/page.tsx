import type { Metadata } from "next";
import { SavedClient } from "@/components/posts/SavedClient";
import { requirePageProfile } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Saved moments",
};

export default async function SavedPage() {
  await requirePageProfile();

  return (
    <main>
      <SavedClient />
    </main>
  );
}
