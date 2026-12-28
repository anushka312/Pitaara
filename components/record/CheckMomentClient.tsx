"use client";

import { useRouter } from "next/navigation";
import { type ChangeEvent, useEffect, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { BigButton } from "@/components/BigButton";
import { ChevronLeftIcon, RefreshIcon } from "@/components/Icons";
import { Message } from "@/components/Message";
import { useI18n } from "@/components/I18nProvider";
import { RecordModal } from "@/components/record/RecordModal";
import { formatTimer } from "@/lib/format";
import {
  blobToDataUrl,
  loadPendingDraft,
  savePendingDraft,
  type PendingMomentDraft,
} from "@/lib/recorder";

/**
 * Exact Review / Check your moment screen from pitaara-ui_(1).html.
 */
export function CheckMomentClient() {
  const router = useRouter();
  const { t } = useI18n();
  const [draft, setDraft] = useState<PendingMomentDraft | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoFilename, setPhotoFilename] = useState<string | null>(null);
  const [redoOpen, setRedoOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const saved = loadPendingDraft();
      setDraft(saved);
      setTranscript(saved?.transcript ?? "");
      setPhotoDataUrl(saved?.photoDataUrl ?? null);
      setPhotoFilename(saved?.photoFilename ?? null);
      setHydrated(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handlePhotoPick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError("Photo must be under 5 MB.");
      return;
    }
    setError(null);
    const dataUrl = await blobToDataUrl(file);
    setPhotoDataUrl(dataUrl);
    setPhotoFilename(file.name);
  }

  function proceed(mode: "now" | "recap") {
    const cleaned = transcript.trim();
    if (!cleaned && !draft?.audioDataUrl && !photoDataUrl) {
      setError("Please record a voice note, write a message, or add a photo.");
      return;
    }

    savePendingDraft({
      audioDataUrl: draft?.audioDataUrl ?? null,
      audioFilename: draft?.audioFilename ?? null,
      audioMimeType: draft?.audioMimeType ?? null,
      durationSeconds: draft?.durationSeconds ?? 0,
      transcript: cleaned,
      detectedLanguage: draft?.detectedLanguage ?? null,
      photoDataUrl,
      photoFilename,
      replyToPostId: draft?.replyToPostId ?? null,
      replyToCircleId: draft?.replyToCircleId ?? null,
      replyToText: draft?.replyToText ?? null,
      deliveryMode: mode,
    });

    router.push(`/send?mode=${mode}`);
  }

  if (!hydrated) {
    return <p className="py-16 text-center text-[14px] text-[#554D52]">{t.loading}</p>;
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
          {t.checkTitle}
        </h1>
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-[14px] pt-1 pb-3">
        {error ? <Message tone="error">{error}</Message> : null}

        <div className="pitaara-card overflow-hidden">
          <div className="flex min-h-[68px] items-center gap-3 px-[14px]">
            <div className="flex-1 leading-[1.45]">
              <div className="font-semibold text-[#1F1A1D]">{t.yourVoice}</div>
              <div className="text-[13px] tabular-nums text-[#554D52]">
                {draft?.audioDataUrl
                  ? formatTimer(draft.durationSeconds || 0)
                  : t.type}
              </div>
            </div>
            {draft?.audioDataUrl ? (
              <AudioPlayer
                src={draft.audioDataUrl}
                variant="iconOnly"
                tone="soft"
                label="recording"
                fallbackDuration={draft.durationSeconds}
              />
            ) : null}
            <button
              type="button"
              onClick={() => setRedoOpen(true)}
              aria-label={t.redo}
              className="flex h-[44px] w-[44px] flex-none cursor-pointer items-center justify-center rounded-full border border-[#F1E6D6] bg-white p-0 text-[#1F1A1D]"
            >
              <RefreshIcon className="h-[18px] w-[18px]" />
            </button>
          </div>
        </div>

        <label className="flex flex-col gap-[6px] text-[13px] font-bold text-[#554D52]">
          {t.transcriptLabel}
          <textarea
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder={t.transcriptPlaceholder}
            className="pitaara-textarea h-[120px] resize-none p-[14px]"
          />
        </label>

        {draft?.replyToText ? (
          <div className="rounded-[14px] border border-[#F0D48A] bg-[#FFF3C9] px-3.5 py-3 text-[13px] text-[#1F1A1D]">
            <span className="font-bold">{t.replyingTo}: </span>
            {draft.replyToText}
          </div>
        ) : null}

        {photoDataUrl ? (
          <div className="relative overflow-hidden rounded-[18px] bg-[#E7DFD6]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photoDataUrl}
              alt="Moment preview"
              className="max-h-[200px] w-full object-cover"
            />
            <button
              type="button"
              onClick={() => {
                setPhotoDataUrl(null);
                setPhotoFilename(null);
              }}
              className="absolute top-3 right-3 cursor-pointer rounded-[10px] border border-[#F1E6D6] bg-white px-3 py-1 text-[12px] font-semibold text-[#1F1A1D]"
            >
              {t.removePhoto}
            </button>
          </div>
        ) : (
          <label className="flex min-h-[130px] flex-1 cursor-pointer items-center justify-center rounded-[18px] bg-[#E7DFD6] text-[15px] font-medium text-[#554D52]">
            + {t.addPhotoOptional}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handlePhotoPick}
              className="sr-only"
            />
          </label>
        )}
      </main>

      <div className="flex flex-none flex-col gap-[10px] pt-3 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
        <BigButton variant="primary" onClick={() => proceed("now")}>
          {t.sendToSomeone}
        </BigButton>
        <BigButton variant="secondary" onClick={() => proceed("recap")}>
          {t.putInPitaara}
        </BigButton>
      </div>

      <RecordModal
        open={redoOpen}
        onClose={() => {
          setRedoOpen(false);
          const refreshed = loadPendingDraft();
          if (refreshed) {
            setDraft(refreshed);
            setTranscript(refreshed.transcript ?? "");
          }
        }}
        defaultDeliveryMode={draft?.deliveryMode}
      />
    </div>
  );
}
