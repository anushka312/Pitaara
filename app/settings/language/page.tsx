import type { Metadata } from "next";
import { LanguageClient } from "@/components/settings/LanguageClient";
import { requirePageProfile } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Choose language",
};

export default async function SettingsLanguagePage() {
  const { profile } = await requirePageProfile();

  return (
    <main>
      <LanguageClient initialProfileLanguage={profile.language} />
    </main>
  );
}
