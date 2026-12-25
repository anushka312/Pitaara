import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Join circle",
};

export default async function JoinCirclePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;

  return (
    <main className="space-y-4">
      <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
        Join circle
      </h1>
      <p className="text-sm leading-relaxed text-muted">
        Placeholder for joining an invite link. Invite code:{" "}
        <code className="rounded bg-surface-muted px-1.5 py-0.5 text-ink">
          {code}
        </code>
      </p>
    </main>
  );
}
