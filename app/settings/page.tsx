import type { Metadata } from "next";
import { BottomNav } from "@/components/BottomNav";

export const metadata: Metadata = {
  title: "Settings",
};

export default function SettingsPage() {
  return (
    <>
      <main className="space-y-4">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
          Settings
        </h1>
        <p className="text-sm leading-relaxed text-muted">
          Placeholder for account preferences, language, listening pace, and
          voice settings.
        </p>
      </main>
      <BottomNav />
    </>
  );
}
