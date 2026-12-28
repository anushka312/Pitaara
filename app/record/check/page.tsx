import type { Metadata } from "next";
import { CheckMomentClient } from "@/components/record/CheckMomentClient";
import { requirePageProfile } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Check your moment",
};

export default async function CheckMomentPage() {
  const { profile } = await requirePageProfile();
  return (
    <main className="pb-4">
      <CheckMomentClient myUserId={profile.id} />
    </main>
  );
}
