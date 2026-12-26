import type { Metadata } from "next";
import { BottomNav } from "@/components/BottomNav";
import { PeopleClient } from "@/components/circles/PeopleClient";
import { requirePageProfile } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "People",
};

export default async function PeoplePage() {
  const { profile } = await requirePageProfile();

  return (
    <>
      <main className="space-y-6">
        <div className="space-y-1">
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
            People
          </h1>
          <p className="text-sm leading-relaxed text-muted">
            Direct chats need no family circle. Create a group or share an
            invite link.
          </p>
        </div>

        <PeopleClient currentUserId={profile.id} />
      </main>
      <BottomNav />
    </>
  );
}
