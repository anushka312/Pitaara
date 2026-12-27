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
      <main>
        <SavedClient />
      </main>
      <BottomNav />
    </>
  );
}
