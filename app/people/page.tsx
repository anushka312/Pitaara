import type { Metadata } from "next";
import { BottomNav } from "@/components/BottomNav";

export const metadata: Metadata = {
  title: "People",
};

export default function PeoplePage() {
  return (
    <>
      <main className="space-y-4">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
          People
        </h1>
        <p className="text-sm leading-relaxed text-muted">
          Placeholder for your family circles, friends circles, direct chats,
          and invite links.
        </p>
      </main>
      <BottomNav />
    </>
  );
}
