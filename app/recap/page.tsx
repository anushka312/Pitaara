import type { Metadata } from "next";
import { BottomNav } from "@/components/BottomNav";

export const metadata: Metadata = {
  title: "Weekly recap",
};

export default function RecapPage() {
  return (
    <>
      <main className="space-y-4">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
          Weekly recap
        </h1>
        <p className="text-sm leading-relaxed text-muted">
          Placeholder for moments kept aside for the weekly recap box.
        </p>
      </main>
      <BottomNav />
    </>
  );
}
