import type { Metadata } from "next";
import { BottomNav } from "@/components/BottomNav";
import { HomeFeedClient } from "@/components/posts/HomeFeedClient";
import { requirePageProfile } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Home",
};

export default async function HomePage() {
  const { profile } = await requirePageProfile();

  return (
    <>
      <main className="space-y-5">
        <div className="space-y-1">
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
            Home
          </h1>
          <p className="text-sm leading-relaxed text-muted">
            Welcome back, {profile.name}.
          </p>
        </div>

        <HomeFeedClient />
      </main>
      <BottomNav />
    </>
  );
}
