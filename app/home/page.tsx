import type { Metadata } from "next";
import { BottomNav } from "@/components/BottomNav";
import { HomeFeedClient } from "@/components/posts/HomeFeedClient";
import { requirePageProfile } from "@/lib/auth/server";
import { createSignedMediaUrl } from "@/lib/storage";

export const metadata: Metadata = {
  title: "Home",
};

export default async function HomePage() {
  const { profile } = await requirePageProfile();
  const userPhotoUrl = await createSignedMediaUrl(profile.photo_path);

  return (
    <>
      <main>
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
