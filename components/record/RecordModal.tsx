"use client";

import { useRouter } from "next/navigation";
import { type ChangeEvent, useEffect, useRef, useState } from "react";
import {
  ImageIcon,
  MicIcon,
  UploadIcon,
} from "@/components/Icons";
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
const EQ_BARS = [14, 24, 18, 30, 22, 34, 20, 28, 16, 26, 18];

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

  const progressPct = Math.min(100, (seconds / MAX_SECONDS) * 100);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1E1016]/55 backdrop-blur-[4px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-modal-title"
    >
      <div className="pitaara-shell animate-pitaara-slide-up w-full max-w-[430px] rounded-t-[36px] border-t border-white/80 px-6 pt-3 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] text-center shadow-[0_-24px_60px_-12px_rgba(34,20,26,0.35)]">
        {/* Bottom-sheet grab handle */}
        <div
          aria-hidden="true"
          className="mx-auto mb-5 h-1.5 w-11 rounded-full bg-ink/15"
        />

        <h2
          id="record-modal-title"
          className="font-title text-[1.65rem] font-extrabold tracking-[-0.03em] text-ink"
        >
          {t.recordTitle}
        </h2>

        {status === "transcribing" ? (
          <div className="flex flex-col items-center justify-center py-12">
            <div className="relative flex h-20 w-20 items-center justify-center">
              <span className="absolute inset-0 animate-spin rounded-full border-4 border-marigold/35 border-t-hot-pink" />
              <MicIcon className="h-7 w-7 text-plum" />
            </div>
            <p className="mt-5 font-title text-base font-bold text-ink">
              {t.transcribing}
            </p>
          </div>
        ) : (
          <>
            {/* Sculptural Mic Button with Pulse Halos */}
            <div className="relative mx-auto my-6 flex h-36 w-36 items-center justify-center">
              {status === "recording" ? (
                <>
                  <span className="animate-pitaara-pulse-ring absolute inset-0 rounded-full bg-hot-pink/35" />
                  <span
                    className="animate-pitaara-pulse-ring absolute inset-2 rounded-full bg-marigold/45"
                    style={{ animationDelay: "0.45s" }}
                  />
                </>
              ) : null}
              <button
                type="button"
                onClick={status === "recording" ? handleDone : startRecording}
                aria-label={status === "recording" ? t.done : t.recordTitle}
                className="relative flex h-[118px] w-[118px] cursor-pointer items-center justify-center rounded-full bg-gradient-to-br from-[#FFD66D] to-[#F59F1D] p-2.5 shadow-[0_14px_34px_-10px_rgba(229,32,90,0.45)] transition-transform duration-200 hover:scale-105 active:scale-92"
              >
                <span className="flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br from-[#F4346E] via-[#E5205A] to-[#9B1D56] text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.3)]">
                  {status === "recording" ? (
                    <span className="h-8 w-8 rounded-[9px] bg-white shadow-sm" />
                  ) : (
                    <MicIcon className="h-11 w-11 stroke-[2]" />
                  )}
                </span>
              </button>
            </div>

            {/* Live Recording EQ + Progress */}
            {status === "recording" ? (
              <div className="mx-auto mb-3 max-w-[260px] space-y-2">
                <div className="flex h-8 items-center justify-center gap-1" aria-hidden="true">
                  {EQ_BARS.map((h, i) => (
                    <span
                      key={i}
                      className="animate-pitaara-eq w-1 rounded-full bg-hot-pink"
                      style={{ height: `${h}px`, animationDelay: `${i * 70}ms` }}
                    />
                  ))}
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-marigold to-hot-pink transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            ) : null}

            <p className="inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-3.5 py-1.5 text-xs font-bold tabular-nums text-ink">
              {status === "recording" ? (
                <>
                  <span className="h-2 w-2 rounded-full bg-hot-pink animate-pulse" />
                  <span>
                    {t.recordingLabel} · {formatTimer(seconds)} / {formatTimer(MAX_SECONDS)}
                  </span>
                </>
              ) : (
                <span className="text-muted">{t.tapToStart}</span>
              )}
            </p>

            {/* Optional Photo Attachment */}
            <div className="mt-5">
              {photoDataUrl ? (
                <div className="pitaara-polaroid relative mx-auto rounded-2xl">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photoDataUrl}
                    alt="Selected photo"
                    className="h-28 w-full rounded-xl object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoDataUrl(null);
                      setPhotoFilename(null);
                    }}
                    className="absolute top-3.5 right-3.5 cursor-pointer rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold text-plum shadow-sm"
                  >
                    {t.removePhoto}
                  </button>
                </div>
              ) : (
                <label className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed border-plum/35 bg-white/85 px-4 text-sm font-bold text-plum transition hover:border-plum hover:bg-primary-soft/60">
                  <ImageIcon className="h-4 w-4" />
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
              <div className="mt-3 space-y-2 rounded-2xl border border-danger/20 bg-danger-soft p-3.5 text-left text-xs leading-relaxed text-ink">
                <p className="font-bold text-[#9F1239]">
                  {errorKind === "permission" ? t.micDeniedTitle : errorMsg}
                </p>
                {errorKind === "permission" ? (
                  <>
                    <p>{t.micDeniedChrome}</p>
                    <p>{t.micDeniedSafari}</p>
                  </>
                ) : null}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={startRecording}
                    className="cursor-pointer rounded-full bg-plum px-3.5 py-1.5 font-bold text-white"
                  >
                    {t.tryAgain}
                  </button>
                </div>
              </div>
            ) : null}

            {/* Upload audio file option */}
            <label className="mt-3.5 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-surface-muted/80 px-3.5 py-1.5 text-xs font-bold text-muted transition hover:bg-surface-muted hover:text-plum">
              <UploadIcon className="h-3.5 w-3.5" />
              <span>{t.uploadAudioInstead}</span>
              <input
                type="file"
                accept="audio/*,.wav,.mp3,.m4a,.aac,.ogg,.webm"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>

            {/* Cancel / Done dual actions */}
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleCancel}
                className="flex min-h-[50px] cursor-pointer items-center justify-center rounded-2xl border border-line-strong bg-white text-[14.5px] font-bold text-ink shadow-xs transition hover:bg-surface-muted active:scale-[0.98]"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={handleDone}
                className="flex min-h-[50px] cursor-pointer items-center justify-center rounded-2xl bg-gradient-to-b from-[#F58032] to-[#DC611A] text-[14.5px] font-bold text-white shadow-[0_10px_22px_-10px_rgba(236,112,36,0.55),inset_0_1px_0_rgba(255,255,255,0.25)] transition hover:brightness-105 active:scale-[0.98]"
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
