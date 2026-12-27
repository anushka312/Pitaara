import type { Metadata } from "next";
import { BottomNav } from "@/components/BottomNav";
import { RecapClient } from "@/components/recap/RecapClient";
import { requirePageProfile } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Pitaara",
};

export default async function RecapPage({
  searchParams,
}: {
  searchParams: Promise<{ circle_id?: string }>;
}) {
  await requirePageProfile();
  const params = await searchParams;

  return (
    <>
      <main>
        <RecapClient initialCircleId={params.circle_id ?? null} />
      </main>
      <BottomNav defaultDeliveryMode="recap" />
    </>
  );
}
