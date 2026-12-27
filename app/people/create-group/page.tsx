import type { Metadata } from "next";
import { CreateGroupClient } from "@/components/circles/CreateGroupClient";
import { requirePageProfile } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Create group",
};

export default async function CreateGroupPage() {
  const { profile } = await requirePageProfile();
  return (
    <main className="pb-6">
      <CreateGroupClient myUserId={profile.id} />
    </main>
  );
}
