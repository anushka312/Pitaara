import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AddFriendClient } from "@/components/circles/AddFriendClient";
import { getProfileByAuthId, requirePageAuth } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Add a person",
};

export default async function AddFriendPage() {
  const { user } = await requirePageAuth();
  const profile = await getProfileByAuthId(user.id);
  if (!profile) redirect("/onboarding");

  return <AddFriendClient />;
}
