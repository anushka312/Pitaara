"use client";

import { useRouter } from "next/navigation";
import { type ChangeEvent, useEffect, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { BigButton } from "@/components/BigButton";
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
    return <p className="py-16 text-center text-base font-semibold text-muted">{t.loading}</p>;
  }

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] flex-col justify-between gap-5">
      <div className="space-y-4">
        {/* Header matching div-9.png */}
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label={t.back}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-xl font-bold text-ink shadow-sm"
          >
            ‹
          </button>
          <div>
            <h1 className="font-heading text-3xl leading-tight text-plum">
              {t.checkTitle}
            </h1>
            <p className="text-sm font-semibold text-ink">{t.checkSubtitle}</p>
          </div>
        </div>

        {error ? <Message tone="error">{error}</Message> : null}

        {/* Audio player + Redo pill */}
        {draft?.audioDataUrl ? (
          <div className="pitaara-card flex items-center justify-between gap-3 rounded-3xl px-4 py-3">
            <AudioPlayer
              src={draft.audioDataUrl}
              label={t.yourVoice}
              fallbackDuration={draft.durationSeconds}
            />
            <button
              type="button"
              onClick={() => setRedoOpen(true)}
              className="shrink-0 rounded-full border-2 border-plum bg-white px-4 py-1.5 text-sm font-bold text-plum hover:bg-primary-soft"
            >
              {t.redo}
            </button>
          </div>
        ) : (
          <div className="pitaara-card flex items-center justify-between gap-3 rounded-3xl px-4 py-3">
            <p className="text-sm text-muted">{t.noDraftError}</p>
            <button
              type="button"
              onClick={() => setRedoOpen(true)}
              className="shrink-0 rounded-full border-2 border-plum bg-white px-4 py-1.5 text-sm font-bold text-plum"
            >
              {t.navMic}
            </button>
          </div>
        )}

        {/* Editable transcript with plum border */}
        <div className="space-y-1.5">
          <label
            htmlFor="check-transcript"
            className="block text-sm font-bold text-ink"
          >
            {t.transcriptLabel}
          </label>
          <textarea
            id="check-transcript"
            rows={5}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder={t.transcriptPlaceholder}
            className="w-full rounded-3xl border-2 border-plum bg-white p-4 text-base leading-relaxed text-ink placeholder:text-subtle"
          />
        </div>

        {/* Optional photo picker matching beige rounded box in div-9.png */}
        <label className="relative flex min-h-[150px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-3xl bg-sand text-center transition hover:brightness-95">
          {photoDataUrl ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photoDataUrl}
                alt="Moment preview"
                className="max-h-60 w-full object-cover"
              />
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  setPhotoDataUrl(null);
                  setPhotoFilename(null);
                }}
                className="absolute top-3 right-3 rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-plum shadow-sm"
              >
                {t.removePhoto}
              </button>
            </>
          ) : (
            <span className="text-sm font-semibold text-ink">
              {t.addPhotoOptional}
            </span>
          )}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={handlePhotoPick}
            className="sr-only"
          />
        </label>
      </div>

      {/* Bottom full-width actions matching div-9.png */}
      <div className="space-y-3 pt-2">
        <BigButton variant="primary" onClick={() => proceed("now")}>
          {t.sendToSomeone}
        </BigButton>
        <BigButton variant="outline" onClick={() => proceed("recap")}>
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
