import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OnboardingForm } from "@/components/auth/OnboardingForm";
import { safeNextPath } from "@/lib/auth/errors";
import { getProfileByAuthId, requirePageAuth } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Onboarding",
};

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { user } = await requirePageAuth();
  const params = await searchParams;
  const nextPath = safeNextPath(params.next);

  const existingProfile = await getProfileByAuthId(user.id);
  if (existingProfile) {
    redirect(nextPath ?? "/home");
  }

  const defaultName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : typeof user.user_metadata?.name === "string"
        ? user.user_metadata.name
        : "";

  return (
    <main className="space-y-6">
      <div className="space-y-2">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
          Set up your Pitaara
        </h1>
        <p className="text-sm leading-relaxed text-muted">
          Tell us who you are and how you like to hear moments from family and
          friends.
        </p>
      </div>

      <OnboardingForm defaultName={defaultName} nextPath={nextPath} />
    </main>
  );
}
