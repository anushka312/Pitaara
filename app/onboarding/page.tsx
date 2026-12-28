import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OnboardingForm } from "@/components/auth/OnboardingForm";
import { safeNextPath } from "@/lib/auth/errors";
import { getProfileByAuthId, requirePageAuth } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Your profile",
};

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { user } = await requirePageAuth();
  const existingProfile = await getProfileByAuthId(user.id);
  const params = await searchParams;
  const nextPath = safeNextPath(params.next);

  if (existingProfile) {
    redirect(nextPath ?? "/home");
  }

  const defaultName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : typeof user.user_metadata?.name === "string"
      ? user.user_metadata.name
      : "";

  return <OnboardingForm defaultName={defaultName} nextPath={nextPath} />;
}
