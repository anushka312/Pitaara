import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Log in",
};

export default function LoginPage() {
  return (
    <main className="space-y-4">
      <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
        Log in
      </h1>
      <p className="text-sm leading-relaxed text-muted">
        Placeholder for Supabase authentication. Sign-in flow will live here.
      </p>
    </main>
  );
}
