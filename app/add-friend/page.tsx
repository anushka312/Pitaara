import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AddFriendClient } from "@/components/circles/AddFriendClient";
import { getProfileByAuthId, requirePageAuth } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Add a person",
};

export default async function AddFriendPage({
  searchParams,
}: {
  searchParams: Promise<{ u?: string }>;
}) {
  const { user } = await requirePageAuth();
  const profile = await getProfileByAuthId(user.id);
  const params = await searchParams;
  const prefill = typeof params.u === "string" ? params.u.trim().toLowerCase() : "";

  if (!profile) {
    const next = prefill ? `/add-friend?u=${encodeURIComponent(prefill)}` : "/add-friend";
    redirect(`/onboarding?next=${encodeURIComponent(next)}`);
  }

  return (
    <AddFriendClient
      myUsername={profile.username}
      myName={profile.name}
      initialQuery={prefill}
    />
  );
}
