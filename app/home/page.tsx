import type { Metadata } from "next";
import { BottomNav } from "@/components/BottomNav";

export const metadata: Metadata = {
  title: "Home",
};

export default function HomePage() {
  return (
    <>
      <main className="space-y-4">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
          Home
        </h1>
        <p className="text-sm leading-relaxed text-muted">
          Placeholder for recent moments shared across your circles and direct
          chats.
        </p>
      </main>
      <BottomNav />
    </>
  );
}
