import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Record",
};

export default function RecordPage() {
  return (
    <main className="space-y-4">
      <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
        Record
      </h1>
      <p className="text-sm leading-relaxed text-muted">
        Placeholder for capturing a voice, text, or photo moment to share now
        or save for the weekly recap box.
      </p>
    </main>
  );
}
