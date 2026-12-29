import type { Metadata } from "next";
import { BottomNav } from "@/components/BottomNav";
import { DemoModeBanner } from "@/components/DemoModeBanner";
import { HomeFeedClient } from "@/components/posts/HomeFeedClient";
import { requirePageProfile } from "@/lib/auth/server";
import { DEMO_PRIMARY_EMAIL } from "@/lib/demo/seed";
import { createSignedMediaUrl } from "@/lib/storage";

export const metadata: Metadata = {
  title: "Home",
};

export default async function HomePage() {
  const { user, profile } = await requirePageProfile();
  const userPhotoUrl = await createSignedMediaUrl(profile.photo_path);
  const isDemoAccount = user.email?.toLowerCase() === DEMO_PRIMARY_EMAIL;

  return (
    <>
      <main>
        {isDemoAccount ? <DemoModeBanner /> : null}
        <HomeFeedClient
          userName={profile.name}
          myUserId={profile.id}
          userPhotoUrl={userPhotoUrl}
        />
      </main>
      <BottomNav />
    </>
  );
}
