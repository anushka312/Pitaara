import type { Metadata } from "next";
import { BottomNav } from "@/components/BottomNav";

export const metadata: Metadata = {
  title: "Saved",
};

export default function SavedPage() {
  return (
    <>
      <main className="space-y-4">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
          Saved
        </h1>
        <p className="text-sm leading-relaxed text-muted">
          Placeholder for moments you have saved to revisit later.
        </p>
      </main>
      <BottomNav />
    </>
  );
}
