import type { Metadata } from "next";
import { BottomNav } from "@/components/BottomNav";
import { HomeFeedClient } from "@/components/posts/HomeFeedClient";
import { requirePageProfile } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Home",
};

export default async function HomePage() {
  const { profile } = await requirePageProfile();

  return (
    <>
      <main>
        <HomeFeedClient userName={profile.name} myUserId={profile.id} />
      </main>
      <BottomNav />
    </>
  );
}
