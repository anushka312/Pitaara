import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BigButton } from "@/components/BigButton";
import { JoinCircleClient } from "@/components/circles/JoinCircleClient";
import { Message } from "@/components/Message";
import { getAuthenticatedContext, getProfileByAuthId } from "@/lib/auth/server";
import { formatRecapLabel } from "@/lib/circles";
import { createAdminClient } from "@/lib/supabase/admin";
import type { CircleType, RecapDay } from "@/lib/types";

export const metadata: Metadata = {
  title: "Join circle",
};

interface CircleInvitePreview {
  name: string | null;
  type: CircleType;
  recap_day: RecapDay;
  recap_time: string;
  timezone: string;
}

export default async function JoinCirclePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const inviteCode = code.trim().toUpperCase();

  const { user } = await getAuthenticatedContext();
  if (user) {
    const profile = await getProfileByAuthId(user.id);
    if (!profile) {
      redirect(`/onboarding?next=${encodeURIComponent(`/join/${inviteCode}`)}`);
    }
  }

  let circlePreview: CircleInvitePreview | null = null;

  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from("circles")
      .select("name, type, recap_day, recap_time, timezone")
      .eq("invite_code", inviteCode)
      .maybeSingle();

    if (data) {
      circlePreview = data as CircleInvitePreview;
    }
  } catch {
    circlePreview = null;
  }

  return (
    <main className="space-y-6">
      <div className="space-y-2">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
          Join circle
        </h1>
        <p className="text-sm text-muted">
          Invite code:{" "}
          <code className="rounded bg-surface-muted px-1.5 py-0.5 font-semibold text-ink">
            {inviteCode}
          </code>
        </p>
      </div>

      {!circlePreview ? (
        <div className="pitaara-card space-y-4 rounded-3xl p-6">
          <Message tone="error" title="Invite not found">
            This invite link looks invalid or expired. Ask your friend for a
            fresh link.
          </Message>
          <Link href="/people" className="block">
            <BigButton variant="secondary">Go to People</BigButton>
          </Link>
        </div>
      ) : (
        <div className="pitaara-card space-y-5 rounded-3xl p-6">
          <div className="space-y-1">
            <span className="inline-block rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold capitalize text-ink">
              {circlePreview.type}
            </span>
            <h2 className="font-serif text-2xl font-semibold text-ink">
              {circlePreview.type === "direct"
                ? "Direct chat invite"
                : circlePreview.name || "Pitaara circle"}
            </h2>
            <p className="text-xs text-muted">
              Weekly box:{" "}
              {formatRecapLabel(
                circlePreview.recap_day,
                circlePreview.recap_time,
                circlePreview.timezone
              )}
            </p>
          </div>

          {user ? (
            <JoinCircleClient inviteCode={inviteCode} />
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-muted">
                Log in or sign up to join this {circlePreview.type === "direct" ? "chat" : "circle"}.
              </p>
              <Link
                href={`/login?next=${encodeURIComponent(`/join/${inviteCode}`)}`}
                className="block"
              >
                <BigButton>Log in to join</BigButton>
              </Link>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
