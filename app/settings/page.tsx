import type { Metadata } from "next";
import Link from "next/link";
import { BottomNav } from "@/components/BottomNav";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { requirePageProfile } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Settings",
};

export default async function SettingsPage() {
  const { user, profile } = await requirePageProfile();

  return (
    <>
      <main className="space-y-6">
        <div className="space-y-2">
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
            Settings
          </h1>
          <p className="text-sm leading-relaxed text-muted">
            Your account and listening preferences.
          </p>
        </div>

        <section className="pitaara-card space-y-2 rounded-3xl p-5 text-sm">
          <p className="font-semibold text-ink">{profile.name}</p>
          <p className="text-muted">@{profile.username}</p>
          {user.email ? <p className="text-subtle">{user.email}</p> : null}
          <p className="pt-2 text-muted">
            Language: <span className="font-medium text-ink">{profile.language}</span> ·
            Style: <span className="font-medium text-ink">{profile.style}</span> ·
            Pace: <span className="font-medium text-ink">{Number(profile.speech_pace).toFixed(1)}×</span>
          </p>
        </section>

        <section className="grid grid-cols-2 gap-3">
          <Link
            href="/saved"
            className="pitaara-card rounded-2xl p-4 text-center text-sm font-semibold text-ink hover:bg-surface-muted"
          >
            Saved moments
          </Link>
          <Link
            href="/record"
            className="pitaara-card rounded-2xl p-4 text-center text-sm font-semibold text-ink hover:bg-surface-muted"
          >
            Record moment
          </Link>
        </section>

        <LogoutButton />
      </main>
      <BottomNav />
    </>
  );
}
