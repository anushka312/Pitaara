"use client";

import { useRouter } from "next/navigation";
import { type ChangeEvent, useEffect, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { BigButton } from "@/components/BigButton";
import {
  ChevronLeftIcon,
  ImageIcon,
  MicIcon,
  RefreshIcon,
} from "@/components/Icons";
import { Message } from "@/components/Message";
import { useI18n } from "@/components/I18nProvider";
import { RecordModal } from "@/components/record/RecordModal";
import {
  blobToDataUrl,
  loadPendingDraft,
  savePendingDraft,
  type PendingMomentDraft,
} from "@/lib/recorder";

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
    return <p className="py-16 text-center text-sm font-medium text-muted">{t.loading}</p>;
  }

  return (
    <div className="flex min-h-[calc(100dvh-5rem)] flex-col justify-between gap-6 animate-pitaara-slide-in">
      <div className="space-y-4">
        <header className="flex items-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label={t.back}
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-surface text-ink transition-colors hover:border-line-strong"
          >
            <ChevronLeftIcon className="h-5 w-5" />
          </button>
          <div>
            <h1 className="font-title text-[24px] font-bold leading-tight tracking-[-0.02em] text-ink">
              {t.checkTitle}
            </h1>
            <p className="text-[13px] text-muted">{t.checkSubtitle}</p>
          </div>
        </header>

        {error ? <Message tone="error">{error}</Message> : null}

        {draft?.audioDataUrl ? (
          <div className="pitaara-card flex items-center justify-between gap-3 p-4">
            <AudioPlayer
              src={draft.audioDataUrl}
              label={t.yourVoice}
              fallbackDuration={draft.durationSeconds}
            />
            <button
              type="button"
              onClick={() => setRedoOpen(true)}
              className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-[14px] border border-line-strong bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-muted"
            >
              <RefreshIcon className="h-3.5 w-3.5" />
              <span>{t.redo}</span>
            </button>
          </div>
        ) : (
          <div className="pitaara-card flex items-center justify-between gap-3 p-4">
            <p className="text-xs font-medium text-muted">{t.noDraftError}</p>
            <button
              type="button"
              onClick={() => setRedoOpen(true)}
              className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-[14px] bg-plum px-3.5 text-xs font-bold text-white"
            >
              <MicIcon className="h-3.5 w-3.5" />
              <span>{t.navMic}</span>
            </button>
          </div>
        )}

        <div className="pitaara-card space-y-2 p-4">
          <label htmlFor="check-transcript" className="block text-[13px] font-bold text-ink">
            {t.transcriptLabel}
          </label>
          <textarea
            id="check-transcript"
            rows={5}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder={t.transcriptPlaceholder}
            className="pitaara-input w-full resize-none p-3.5 text-[15px] leading-relaxed"
          />
        </div>

        {photoDataUrl ? (
          <div className="pitaara-card relative overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photoDataUrl}
              alt="Moment preview"
              className="max-h-60 w-full object-cover"
            />
            <button
              type="button"
              onClick={() => {
                setPhotoDataUrl(null);
                setPhotoFilename(null);
              }}
              className="absolute top-3 right-3 cursor-pointer rounded-[12px] bg-surface px-3 py-1.5 text-xs font-bold text-ink border border-line"
            >
              {t.removePhoto}
            </button>
          </div>
        ) : (
          <label className="flex min-h-[112px] cursor-pointer flex-col items-center justify-center gap-2 rounded-[20px] border border-dashed border-line-strong bg-surface px-4 text-center transition-colors hover:bg-surface-muted">
            <ImageIcon className="h-5 w-5 text-muted" />
            <span className="text-sm font-semibold text-ink">{t.addPhotoOptional}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handlePhotoPick}
              className="sr-only"
            />
          </label>
        )}
      </div>

      <div className="space-y-2.5 pt-2">
        <BigButton variant="primary" onClick={() => proceed("recap")}>
          {t.putInPitaara}
        </BigButton>
        <BigButton variant="secondary" onClick={() => proceed("now")}>
          {t.sendToSomeone}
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
