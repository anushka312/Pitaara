"use client";

import { useRouter } from "next/navigation";
import { type ChangeEvent, useEffect, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { BigButton } from "@/components/BigButton";
import {
  ChevronLeftIcon,
  GiftBoxIcon,
  ImageIcon,
  MicIcon,
  RefreshIcon,
  SendIcon,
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
    return <p className="py-16 text-center text-sm font-semibold text-muted">{t.loading}</p>;
  }

  return (
    <div className="flex min-h-[calc(100dvh-5rem)] flex-col justify-between gap-6 animate-pitaara-fade-up">
      <div className="space-y-4">
        <div className="flex items-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label={t.back}
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-white text-ink shadow-xs transition hover:border-plum/30 hover:text-plum active:scale-95"
          >
            <ChevronLeftIcon className="h-5 w-5" />
          </button>
          <div>
            <h1 className="font-title text-[1.65rem] font-extrabold leading-tight tracking-[-0.03em] text-ink">
              {t.checkTitle}
            </h1>
            <p className="text-xs font-medium text-muted">{t.checkSubtitle}</p>
          </div>
        </div>

        {error ? <Message tone="error">{error}</Message> : null}

        {/* Voice playback card */}
        {draft?.audioDataUrl ? (
          <div className="pitaara-card flex items-center justify-between gap-3 rounded-[26px] px-4 py-3.5">
            <AudioPlayer
              src={draft.audioDataUrl}
              label={t.yourVoice}
              fallbackDuration={draft.durationSeconds}
            />
            <button
              type="button"
              onClick={() => setRedoOpen(true)}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-line-strong bg-white px-3.5 py-2 text-xs font-bold text-plum shadow-xs transition hover:border-plum/40 hover:bg-primary-soft active:scale-95"
            >
              <RefreshIcon className="h-3.5 w-3.5" />
              <span>{t.redo}</span>
            </button>
          </div>
        ) : (
          <div className="pitaara-card flex items-center justify-between gap-3 rounded-[26px] px-4 py-4">
            <p className="text-xs font-medium text-muted">{t.noDraftError}</p>
            <button
              type="button"
              onClick={() => setRedoOpen(true)}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-plum px-3.5 py-2 text-xs font-bold text-white shadow-xs"
            >
              <MicIcon className="h-3.5 w-3.5" />
              <span>{t.navMic}</span>
            </button>
          </div>
        )}

        {/* Editable transcript */}
        <div className="pitaara-card space-y-2 rounded-[26px] p-4">
          <label
            htmlFor="check-transcript"
            className="block text-[13px] font-bold text-ink"
          >
            {t.transcriptLabel}
          </label>
          <textarea
            id="check-transcript"
            rows={5}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder={t.transcriptPlaceholder}
            className="pitaara-input w-full resize-none rounded-2xl p-3.5 text-[15px] leading-relaxed"
          />
        </div>

        {/* Polaroid-style photo upload */}
        {photoDataUrl ? (
          <div className="pitaara-polaroid relative rounded-[26px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photoDataUrl}
              alt="Moment preview"
              className="max-h-60 w-full rounded-[18px] object-cover"
            />
            <button
              type="button"
              onClick={() => {
                setPhotoDataUrl(null);
                setPhotoFilename(null);
              }}
              className="absolute top-4 right-4 cursor-pointer rounded-full bg-white/95 px-3 py-1.5 text-xs font-bold text-plum shadow-md"
            >
              {t.removePhoto}
            </button>
          </div>
        ) : (
          <label className="flex min-h-[126px] cursor-pointer flex-col items-center justify-center gap-2 rounded-[26px] border-[1.5px] border-dashed border-plum/30 bg-white/75 px-4 text-center transition hover:border-plum/60 hover:bg-primary-soft/35">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-soft text-plum">
              <ImageIcon className="h-5 w-5" />
            </span>
            <span className="text-sm font-bold text-ink">{t.addPhotoOptional}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handlePhotoPick}
              className="sr-only"
            />
          </label>
        )}
      </div>

      {/* Bottom dual actions */}
      <div className="space-y-2.5 pt-2">
        <BigButton variant="primary" onClick={() => proceed("now")}>
          <SendIcon className="h-4 w-4" />
          <span>{t.sendToSomeone}</span>
        </BigButton>
        <BigButton variant="amber" onClick={() => proceed("recap")}>
          <GiftBoxIcon className="h-4 w-4" />
          <span>{t.putInPitaara}</span>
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
