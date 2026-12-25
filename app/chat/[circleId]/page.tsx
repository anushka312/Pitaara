import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Chat",
};

export default async function ChatPage({
  params,
}: {
  params: Promise<{ circleId: string }>;
}) {
  const { circleId } = await params;

  return (
    <main className="space-y-4">
      <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
        Chat
      </h1>
      <p className="text-sm leading-relaxed text-muted">
        Placeholder for circle conversation:{" "}
        <code className="rounded bg-surface-muted px-1.5 py-0.5 text-ink">
          {circleId}
        </code>
      </p>
    </main>
  );
}
