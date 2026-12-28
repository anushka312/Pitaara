"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useI18n } from "@/components/I18nProvider";
import { BigButton } from "@/components/BigButton";
import { ChevronLeftIcon, MicIcon } from "@/components/Icons";
import { AvatarCircle } from "@/components/PitaaraArt";
import { RecordModal } from "@/components/record/RecordModal";
import { savePendingDraft } from "@/lib/recorder";

/**
 * Exact Reply screen from pitaara-ui_(1).html:
 * white quote card with 44px avatar, centered 112px #B8430A circular mic button,
 * "Tap to reply" heading, chunky "Send reply" CTA, "Type instead" ghost button.
 */
export function ReplyClient({
  toName,
  snippet,
  postId,
  circleId,
}: {
  toName: string;
  snippet: string;
  postId: string | null;
  circleId: string | null;
}) {
  const router = useRouter();
  const { t } = useI18n();
  const [recordOpen, setRecordOpen] = useState(false);

  function goTypeInstead() {
    savePendingDraft({
      audioDataUrl: null,
      audioFilename: null,
      audioMimeType: null,
      durationSeconds: 0,
      transcript: "",
      detectedLanguage: null,
      photoDataUrl: null,
      photoFilename: null,
      deliveryMode: "now",
      replyToPostId: postId,
      replyToCircleId: circleId,
      replyToText: snippet || null,
    });
    router.push("/record/check");
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-[72px] flex-none items-center gap-3">
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Back"
          className="flex h-[44px] w-[44px] flex-none cursor-pointer items-center justify-center rounded-full border border-[#F1E6D6] bg-white p-0 text-[#1F1A1D]"
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </button>
        <h1 className="m-0 flex-1 text-[18px] font-extrabold text-[#1F1A1D]">
          Reply to {toName}
        </h1>
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-3 pt-1 pb-3">
        <div className="pitaara-card overflow-hidden">
          <div className="flex min-h-[68px] items-center gap-3 px-[14px]">
            <AvatarCircle name={toName} size="md" />
            <div className="min-w-0 flex-1 leading-[1.45]">
              <div className="truncate font-semibold text-[#1F1A1D]">{toName}</div>
              <div className="truncate text-[13px] text-[#554D52]">
                {snippet || "Shared a moment with you"}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center gap-5">
          <button
            type="button"
            onClick={() => setRecordOpen(true)}
            aria-label="Record reply"
            className="pitaara-btn-primary flex h-[112px] w-[112px] flex-none cursor-pointer items-center justify-center rounded-full text-white"
          >
            <MicIcon className="h-[42px] w-[42px]" />
          </button>
          <div className="text-center">
            <h1 className="m-0 text-[28px] font-extrabold leading-[1.25] text-[#1F1A1D]">
              Tap to reply
            </h1>
            <p className="mt-2 text-[15px] leading-[1.5] text-[#1F1A1D]/72">
              {toName} will hear it in their own language.
            </p>
          </div>
        </div>
      </main>

      <div className="flex flex-none flex-col gap-[10px] pt-3 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
        <BigButton variant="primary" onClick={() => setRecordOpen(true)}>
          Send reply
        </BigButton>
        <BigButton variant="ghost" onClick={goTypeInstead} className="text-[#1F1A1D]">
          {t.typeInstead}
        </BigButton>
      </div>

      <RecordModal
        open={recordOpen}
        onClose={() => setRecordOpen(false)}
        defaultDeliveryMode="now"
        replyTo={
          circleId
            ? { postId: postId ?? "", circleId, text: snippet || null }
            : null
        }
      />
    </div>
  );
}
