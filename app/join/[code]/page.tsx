import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BigButton } from "@/components/BigButton";
import { JoinCircleClient } from "@/components/circles/JoinCircleClient";
import { ChevronLeftIcon } from "@/components/Icons";
import { Message } from "@/components/Message";
import { AvatarCircle } from "@/components/PitaaraArt";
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

  const circleTitle =
    circlePreview?.type === "direct"
      ? "Direct chat invite"
      : circlePreview?.name || "Pitaara circle";

  return (
    <div className="-mx-5 flex min-h-dvh flex-col bg-[#FEFACA] px-5 text-[#1F1A1D]">
      <header className="flex h-[72px] flex-none items-center gap-3">
        <Link
          href={user ? "/people" : "/"}
          aria-label="Back"
          className="flex h-[44px] w-[44px] flex-none items-center justify-center rounded-full border border-[#F1E6D6] bg-white text-[#1F1A1D]"
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </Link>
        <h1 className="m-0 flex-1 text-[18px] font-extrabold text-[#1F1A1D]" />
      </header>

      <main className="flex min-h-0 flex-1 flex-col justify-center gap-[28px] pb-3">
        {!circlePreview ? (
          <div className="pitaara-card space-y-4 p-5">
            <Message tone="error" title="Link doesn’t work">
              Ask for a new invite link. Code <strong>{inviteCode}</strong> was not found.
            </Message>
            <Link href={user ? "/people" : "/"} className="block">
              <BigButton variant="secondary">Home</BigButton>
            </Link>
          </div>
        ) : (
          <>
            <div className="flex justify-center">
              <AvatarCircle name={circleTitle} size="xl" />
            </div>

            <div className="text-center">
              <h1 className="m-0 text-[28px] font-extrabold leading-[1.25] text-[#1F1A1D]">
                You’re invited
              </h1>
              <p className="mt-2 text-[15px] leading-[1.5] text-[#1F1A1D]/72">
                Join to hear the family’s week in your language.
              </p>
            </div>

            <div className="pitaara-card overflow-hidden">
              <div className="flex min-h-[68px] items-center gap-3 px-[14px]">
                <AvatarCircle name={circleTitle} size="md" />
                <div className="min-w-0 flex-1 leading-[1.45]">
                  <div className="truncate font-semibold text-[#1F1A1D]">
                    {circleTitle}
                  </div>
                  <div className="truncate text-[13px] text-[#554D52]">
                    {circlePreview.type} ·{" "}
                    {formatRecapLabel(
                      circlePreview.recap_day,
                      circlePreview.recap_time,
                      circlePreview.timezone
                    )}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </main>

      {circlePreview ? (
        <div className="flex flex-none flex-col gap-[10px] pt-3 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
          {user ? (
            <JoinCircleClient inviteCode={inviteCode} />
          ) : (
            <Link
              href={`/login?next=${encodeURIComponent(`/join/${inviteCode}`)}`}
              className="block"
            >
              <BigButton>Join family</BigButton>
            </Link>
          )}
          <Link href={user ? "/home" : "/"} className="block">
            <BigButton variant="ghost" className="text-[#1F1A1D]">
              Not now
            </BigButton>
          </Link>
        </div>
      ) : null}
    </div>
  );
}
