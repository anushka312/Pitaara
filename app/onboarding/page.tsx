import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Onboarding",
};

export default function OnboardingPage() {
  return (
    <main className="space-y-4">
      <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
        Onboarding
      </h1>
      <p className="text-sm leading-relaxed text-muted">
        Placeholder for profile setup, preferred language, speaking style, and
        voice consent.
      </p>
    </main>
  );
}
