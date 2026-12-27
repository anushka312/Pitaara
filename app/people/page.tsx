import type { Metadata } from "next";
import { BottomNav } from "@/components/BottomNav";
import { PeopleClient } from "@/components/circles/PeopleClient";
import { requirePageProfile } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "People",
};

export default async function PeoplePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { profile } = await requirePageProfile();
  const params = await searchParams;
  const initialTab = params.tab === "groups" ? "groups" : "friends";

  return (
    <>
      <main>
        <PeopleClient myUserId={profile.id} initialTab={initialTab} />
      </main>
      <BottomNav />
    </>
  );
}
