import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BigButton } from "@/components/BigButton";
import { JoinCircleClient } from "@/components/circles/JoinCircleClient";
import { ClockIcon } from "@/components/Icons";
import { Message } from "@/components/Message";
import { PitaaraLogoMark } from "@/components/PitaaraArt";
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
    if (data) circlePreview = data as CircleInvitePreview;
  } catch {
    circlePreview = null;
  }

  return (
    <main className="flex min-h-[calc(100dvh-6rem)] flex-col justify-center gap-6 animate-pitaara-slide-in">
      <div className="space-y-1.5 text-center">
        <p className="text-xs font-bold uppercase tracking-[0.1em] text-plum">
          You&apos;re invited
        </p>
        <h1 className="font-title text-[26px] font-bold tracking-[-0.025em] text-ink">
          Join circle
        </h1>
        <p className="text-sm text-muted">
          Code{" "}
          <code className="rounded-[8px] bg-surface-muted px-2 py-0.5 font-bold tracking-wider text-ink">
            {inviteCode}
          </code>
        </p>
      </div>

      {!circlePreview ? (
        <div className="pitaara-card space-y-4 p-6">
          <Message tone="error" title="Invite not found">
            This invite link looks invalid or expired. Ask your friend for a
            fresh link.
          </Message>
          <Link href="/people" className="block">
            <BigButton variant="secondary">Go to People</BigButton>
          </Link>
        </div>
      ) : (
        <div className="pitaara-card overflow-hidden">
          <div className="flex flex-col items-center bg-cream px-6 py-7 text-center">
            <PitaaraLogoMark size="sm" />
            <span className="mt-3 rounded-[10px] bg-surface px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-ink">
              {circlePreview.type}
            </span>
            <h2 className="mt-2 font-title text-xl font-bold text-ink">
              {circlePreview.type === "direct"
                ? "Direct chat invite"
                : circlePreview.name || "Pitaara circle"}
            </h2>
            <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
              <ClockIcon className="h-3.5 w-3.5" />
              <span>
                {formatRecapLabel(
                  circlePreview.recap_day,
                  circlePreview.recap_time,
                  circlePreview.timezone
                )}
              </span>
            </p>
          </div>

          <div className="space-y-4 p-5">
            {user ? (
              <JoinCircleClient inviteCode={inviteCode} />
            ) : (
              <div className="space-y-3 text-center">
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
        </div>
      )}
    </main>
  );
}
