"use client";

import { useRouter } from "next/navigation";
import { type ChangeEvent, useEffect, useRef, useState } from "react";
import { useI18n } from "@/components/I18nProvider";
import { formatTimer } from "@/lib/format";
import {
  blobToDataUrl,
  extensionForMimeType,
  getRecorderErrorInfo,
  pickSupportedAudioFormat,
  savePendingDraft,
} from "@/lib/recorder";

const MAX_SECONDS = 30;

export function RecordModal({
  open,
  onClose,
  defaultDeliveryMode,
  replyTo,
}: {
  open: boolean;
  onClose: () => void;
  defaultDeliveryMode?: "now" | "recap";
  replyTo?: { postId: string; circleId: string; text?: string | null } | null;
}) {
  const router = useRouter();
  const { t } = useI18n();
  const [status, setStatus] = useState<
    "idle" | "recording" | "transcribing" | "error"
  >("idle");
  const [seconds, setSeconds] = useState(0);
  const [errorKind, setErrorKind] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Image upload right inside the same modal alongside recording audio
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoFilename, setPhotoFilename] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const secondsRef = useRef(0);
  const cancelledRef = useRef(false);
  const photoDataUrlRef = useRef<string | null>(null);
  const photoFilenameRef = useRef<string | null>(null);

  useEffect(() => {
    photoDataUrlRef.current = photoDataUrl;
    photoFilenameRef.current = photoFilename;
  }, [photoDataUrl, photoFilename]);

  function cleanupMedia() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
  }

  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (!open) {
      setStatus("idle");
      setSeconds(0);
      setErrorKind(null);
      setErrorMsg(null);
      setPhotoDataUrl(null);
      setPhotoFilename(null);
    }
  }

  useEffect(() => {
    if (!open) {
      cancelledRef.current = true;
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupMedia();
      secondsRef.current = 0;
    }
    return () => {
      cleanupMedia();
    };
  }, [open]);

  async function processAudioBlob(blob: Blob, filename: string, durationSec: number) {
    setStatus("transcribing");
    setErrorMsg(null);
    setErrorKind(null);

    try {
      const formData = new FormData();
      formData.append("file", blob, filename);
      if (durationSec > 0) {
        formData.append("duration_seconds", String(Math.min(MAX_SECONDS, durationSec)));
      }

      const response = await fetch("/api/transcribe", {
        method: "POST",
        body: formData,
      });

      const data = (await response.json()) as {
        transcript?: string;
        language_code?: string | null;
        error?: string;
      };

      const dataUrl = await blobToDataUrl(blob);

      if (!response.ok) {
        savePendingDraft({
          audioDataUrl: dataUrl,
          audioFilename: filename,
          audioMimeType: blob.type || "audio/webm",
          durationSeconds: Math.max(1, Math.round(durationSec)),
          transcript: "",
          detectedLanguage: null,
          photoDataUrl: photoDataUrlRef.current,
          photoFilename: photoFilenameRef.current,
          deliveryMode: defaultDeliveryMode,
          replyToPostId: replyTo?.postId || null,
          replyToCircleId: replyTo?.circleId ?? null,
          replyToText: replyTo?.text ?? null,
        });
        setErrorMsg(data.error ?? t.errorGeneric);
        setStatus("error");
        return;
      }

      savePendingDraft({
        audioDataUrl: dataUrl,
        audioFilename: filename,
        audioMimeType: blob.type || "audio/webm",
        durationSeconds: Math.max(1, Math.round(durationSec)),
        transcript: data.transcript ?? "",
        detectedLanguage: data.language_code ?? null,
        photoDataUrl: photoDataUrlRef.current,
        photoFilename: photoFilenameRef.current,
        deliveryMode: defaultDeliveryMode,
        replyToPostId: replyTo?.postId || null,
        replyToCircleId: replyTo?.circleId ?? null,
        replyToText: replyTo?.text ?? null,
      });

      onClose();
      router.push("/record/check");
    } catch {
      setErrorMsg("Could not reach the server to transcribe. Check your connection and try again.");
      setStatus("error");
    }
  }

  async function startRecording() {
    setErrorMsg(null);
    setErrorKind(null);
    cancelledRef.current = false;

    if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      const info = getRecorderErrorInfo(null);
      setErrorKind(info.kind);
      setErrorMsg(info.message);
      setStatus("error");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const chosen = pickSupportedAudioFormat();
      const options: MediaRecorderOptions = chosen.mimeType
        ? { mimeType: chosen.mimeType }
        : {};
      const recorder = new MediaRecorder(stream, options);
      recorderRef.current = recorder;
      chunksRef.current = [];
      secondsRef.current = 0;
      setSeconds(0);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const elapsed = secondsRef.current;
        const mimeType =
          recorder.mimeType || chosen.mimeType || "audio/webm";
        const ext = extensionForMimeType(mimeType);
        const blob = new Blob(chunksRef.current, { type: mimeType });
        cleanupMedia();

        if (cancelledRef.current || blob.size === 0) {
          return;
        }
        void processAudioBlob(blob, `moment.${ext}`, Math.max(1, elapsed));
      };

      recorder.start(250);
      setStatus("recording");

      timerRef.current = setInterval(() => {
        secondsRef.current += 1;
        setSeconds(secondsRef.current);
        if (secondsRef.current >= MAX_SECONDS) {
          if (recorderRef.current && recorderRef.current.state === "recording") {
            recorderRef.current.stop();
          }
        }
      }, 1000);
    } catch (err) {
      cleanupMedia();
      const info = getRecorderErrorInfo(err);
      setErrorKind(info.kind);
      setErrorMsg(info.message);
      setStatus("error");
    }
  }

  function handleDone() {
    if (status === "recording" && recorderRef.current?.state === "recording") {
      cancelledRef.current = false;
      recorderRef.current.stop();
      return;
    }
    // If user picked a photo without recording audio, continue straight to Check & Edit
    if (photoDataUrl) {
      savePendingDraft({
        audioDataUrl: null,
        audioFilename: null,
        audioMimeType: null,
        durationSeconds: 0,
        transcript: "",
        detectedLanguage: null,
        photoDataUrl,
        photoFilename,
        deliveryMode: defaultDeliveryMode,
        replyToPostId: replyTo?.postId || null,
        replyToCircleId: replyTo?.circleId ?? null,
        replyToText: replyTo?.text ?? null,
      });
      onClose();
      router.push("/record/check");
      return;
    }
    if (status === "idle") {
      void startRecording();
    }
  }

  function handleCancel() {
    cancelledRef.current = true;
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    cleanupMedia();
    onClose();
  }

  async function handleFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg("Audio file must be under 10 MB.");
      setStatus("error");
      return;
    }
    await processAudioBlob(file, file.name, 0);
  }

  async function handlePhotoUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg("Photo must be under 5 MB.");
      return;
    }
    setErrorMsg(null);
    const dataUrl = await blobToDataUrl(file);
    setPhotoDataUrl(dataUrl);
    setPhotoFilename(file.name);
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/55 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-modal-title"
    >
      <div className="w-full max-w-[390px] animate-pitaara-fade-up rounded-t-[36px] bg-cream px-6 pt-7 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] text-center shadow-2xl">
        <h2
          id="record-modal-title"
          className="font-heading text-4xl text-plum"
        >
          {t.recordTitle}
        </h2>

        {status === "transcribing" ? (
          <div className="flex flex-col items-center justify-center py-10">
            <div className="h-20 w-20 animate-spin rounded-full border-4 border-marigold border-t-hot-pink" />
            <p className="mt-5 text-base font-bold text-ink">{t.transcribing}</p>
          </div>
        ) : (
          <>
            <div className="relative mx-auto my-5 flex h-36 w-36 items-center justify-center">
              {status === "recording" ? (
                <span className="absolute inset-0 rounded-full bg-marigold animate-pitaara-pulse-ring" />
              ) : null}
              <button
                type="button"
                onClick={status === "recording" ? handleDone : startRecording}
                aria-label={status === "recording" ? t.done : t.recordTitle}
                className="relative flex h-32 w-32 items-center justify-center rounded-full bg-marigold p-3 shadow-md transition active:scale-95"
              >
                <span className="flex h-full w-full items-center justify-center rounded-full bg-hot-pink text-white">
                  {status === "recording" ? (
                    <svg viewBox="0 0 24 24" className="h-11 w-11" fill="currentColor">
                      <rect x="7" y="7" width="10" height="10" rx="2" />
                    </svg>
                  ) : (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src="/mic-icon.png"
                      alt="Microphone"
                      className="h-12 w-12 object-contain brightness-0 invert"
                    />
                  )}
                </span>
              </button>
            </div>

            <p className="text-base font-bold tabular-nums text-ink">
              {status === "recording"
                ? `${t.recordingLabel} · ${formatTimer(seconds)} / ${formatTimer(MAX_SECONDS)}`
                : t.tapToStart}
            </p>

            {/* Image upload option right inside the same modal */}
            <div className="mt-4">
              {photoDataUrl ? (
                <div className="relative mx-auto overflow-hidden rounded-2xl border-2 border-plum/30 bg-sand">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photoDataUrl}
                    alt="Selected photo"
                    className="h-28 w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoDataUrl(null);
                      setPhotoFilename(null);
                    }}
                    className="absolute top-2 right-2 rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold text-plum shadow-sm"
                  >
                    {t.removePhoto}
                  </button>
                </div>
              ) : (
                <label className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-plum/60 bg-white px-4 text-sm font-bold text-plum transition hover:bg-primary-soft/50">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="5" width="18" height="14" rx="2" />
                    <circle cx="8.5" cy="10.5" r="1.5" />
                    <path d="m21 15-5-5-6 6-2-2-5 5" />
                  </svg>
                  <span>{t.addPhotoOptional}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={(e) => void handlePhotoUpload(e)}
                    className="sr-only"
                  />
                </label>
              )}
            </div>

            {errorMsg ? (
              <div className="mt-3 space-y-2 rounded-2xl bg-danger-soft p-3 text-left text-xs leading-relaxed text-ink">
                <p className="font-bold text-hot-pink">
                  {errorKind === "permission" ? t.micDeniedTitle : errorMsg}
                </p>
                {errorKind === "permission" ? (
                  <>
                    <p>{t.micDeniedChrome}</p>
                    <p>{t.micDeniedSafari}</p>
                  </>
                ) : null}
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={startRecording}
                    className="rounded-full bg-plum px-3.5 py-1.5 font-bold text-white"
                  >
                    {t.tryAgain}
                  </button>
                </div>
              </div>
            ) : null}

            {/* Audio file upload fallback */}
            <label className="mt-3 inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-plum underline underline-offset-2">
              {t.uploadAudioInstead}
              <input
                type="file"
                accept="audio/*,.wav,.mp3,.m4a,.aac,.ogg,.webm"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>

            {/* Cancel | Done orange pills */}
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleCancel}
                className="flex min-h-[52px] items-center justify-center rounded-full border-2 border-orange bg-white text-base font-bold text-orange transition active:scale-[0.98]"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={handleDone}
                className="flex min-h-[52px] items-center justify-center rounded-full bg-orange text-base font-bold text-white shadow-sm transition active:scale-[0.98]"
              >
                {t.done}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
