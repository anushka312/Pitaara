import type { Metadata } from "next";
import { SendToClient } from "@/components/record/SendToClient";
import { requirePageProfile } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Send to",
};

export default async function SendPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const { profile } = await requirePageProfile();
  const params = await searchParams;
  const initialMode = params.mode === "recap" ? "recap" : "now";

  return (
    <main className="pb-4">
      <SendToClient myUserId={profile.id} initialMode={initialMode} />
    </main>
  );
}
