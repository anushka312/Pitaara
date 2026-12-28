import type { Metadata } from "next";
import Link from "next/link";
import { ChatClient } from "@/components/posts/ChatClient";
import { requirePageProfile } from "@/lib/auth/server";
import { getJoinedCircle } from "@/lib/circles-server";
import { createAdminClient } from "@/lib/supabase/admin";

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
  if (!joined) {
    return (
      <main className="space-y-4 py-10 text-center">
        <h1 className="font-heading text-3xl text-plum">Circle unavailable</h1>
        <p className="text-sm text-muted">
          You need to join this circle before viewing its messages.
        </p>
        <Link
          href="/people"
          className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-plum px-6 text-sm font-bold text-white"
        >
          Go to People
        </Link>
      </main>
    );
  }

  const admin = createAdminClient();
  const { data: memberRows } = await admin
    .from("circle_members")
    .select("user_id")
    .eq("circle_id", circleId);

  const memberIds = (memberRows ?? []).map((r) => r.user_id as string);
  const { data: profiles } = memberIds.length
    ? await admin
        .from("users")
        .select("id, name, username, phone, language")
        .in("id", memberIds)
    : { data: [] };

  const members = (profiles ?? []).map((p) => ({
    user_id: p.id as string,
    name: p.name as string,
    username: p.username as string,
    phone: (p.phone as string | null) ?? null,
    language: (p.language as string) || "en-IN",
  }));

  const other =
    joined.circle.type === "direct"
      ? members.find((m) => m.user_id !== profile.id) ?? members[0]
      : null;

  const title =
    joined.circle.type === "direct"
      ? other?.name ?? "Direct chat"
      : joined.circle.name || joined.circle.type;

  return (
    <main>
      <ChatClient
        circleId={joined.circle.id}
        circleName={title}
        circleType={joined.circle.type}
        inviteCode={joined.circle.invite_code}
        recapDay={joined.circle.recap_day}
        recapTime={joined.circle.recap_time}
        timezone={joined.circle.timezone}
        isCreator={joined.circle.created_by === profile.id}
        members={members}
        myUserId={profile.id}
      />
    </main>
  );
}
