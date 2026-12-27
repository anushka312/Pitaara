import type { Metadata } from "next";
import { BottomNav } from "@/components/BottomNav";
import { SettingsClient } from "@/components/settings/SettingsClient";
import { requirePageProfile } from "@/lib/auth/server";
import { createSignedMediaUrl } from "@/lib/storage";

export const metadata: Metadata = {
  title: "Settings",
};

export default async function SettingsPage() {
  const { user, profile } = await requirePageProfile();
  const photoUrl = await createSignedMediaUrl(profile.photo_path);

  return (
    <>
      <main>
        <SettingsClient
          email={user.email ?? null}
          initialProfile={profile}
          initialPhotoUrl={photoUrl}
        />
      </main>
      <BottomNav />
    </>
  );
}
