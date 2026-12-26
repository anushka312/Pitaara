import type { Metadata } from "next";
import Link from "next/link";
import { ChatClient } from "@/components/posts/ChatClient";
import { Message } from "@/components/Message";
import { requirePageProfile } from "@/lib/auth/server";
import { getJoinedCircle } from "@/lib/circles-server";

export const metadata: Metadata = {
  title: "Chat",
};

export default async function ChatPage({
  params,
}: {
  params: Promise<{ circleId: string }>;
}) {
  const { profile } = await requirePageProfile();
  const { circleId } = await params;

  const joined = await getJoinedCircle(circleId, profile.id);

  return (
    <main className="space-y-5">
      <div className="space-y-1">
        <Link
          href="/people"
          className="text-xs font-semibold text-primary hover:underline"
        >
          ← Back to People
        </Link>
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
          {joined
            ? joined.circle.type === "direct"
              ? "Direct chat"
              : joined.circle.name || "Circle chat"
            : "Chat"}
        </h1>
      </div>

      {!joined ? (
        <Message tone="error" title="Not a member">
          You need to join this circle before viewing or posting messages here.
        </Message>
      ) : (
        <ChatClient circleId={circleId} />
      )}
    </main>
  );
}
