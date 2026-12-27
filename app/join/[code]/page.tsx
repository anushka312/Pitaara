import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BigButton } from "@/components/BigButton";
import { JoinCircleClient } from "@/components/circles/JoinCircleClient";
import { ClockIcon } from "@/components/Icons";
import { Message } from "@/components/Message";
import { ClosedBoxArt } from "@/components/PitaaraArt";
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
    <main className="flex min-h-[calc(100dvh-6rem)] flex-col justify-center gap-6 animate-pitaara-fade-up">
      <div className="space-y-1.5 text-center">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-plum">
          You&apos;re invited
        </p>
        <h1 className="font-title text-[2.1rem] font-extrabold tracking-[-0.03em] text-ink">
          Join circle
        </h1>
        <p className="text-sm font-medium text-muted">
          Code{" "}
          <code className="rounded-lg bg-surface-muted px-2 py-0.5 font-bold tracking-wider text-ink">
            {inviteCode}
          </code>
        </p>
      </div>

      {!circlePreview ? (
        <div className="pitaara-card space-y-4 rounded-[30px] p-6">
          <Message tone="error" title="Invite not found">
            This invite link looks invalid or expired. Ask your friend for a
            fresh link.
          </Message>
          <Link href="/people" className="block">
            <BigButton variant="secondary">Go to People</BigButton>
          </Link>
        </div>
      ) : (
        <div className="pitaara-card overflow-hidden rounded-[32px]">
          <div className="pitaara-hero-box flex flex-col items-center px-6 py-7 text-center">
            <ClosedBoxArt className="h-32 w-36 animate-pitaara-float" />
            <span className="mt-2 inline-block rounded-full bg-white/70 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#5A3400] backdrop-blur-sm">
              {circlePreview.type}
            </span>
            <h2 className="mt-2 font-title text-2xl font-extrabold tracking-[-0.02em] text-[#2E1A00]">
              {circlePreview.type === "direct"
                ? "Direct chat invite"
                : circlePreview.name || "Pitaara circle"}
            </h2>
            <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#5A3400]">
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

          <div className="space-y-4 p-6">
            {user ? (
              <JoinCircleClient inviteCode={inviteCode} />
            ) : (
              <div className="space-y-3 text-center">
                <p className="text-sm font-medium text-muted">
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
