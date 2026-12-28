"use client";

import { useRouter } from "next/navigation";
import { type ChangeEvent, useEffect, useRef, useState } from "react";
import {
  CloseIcon,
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
const BAR_COUNT = 21;
const IDLE_BARS = [
  14, 22, 34, 20, 44, 30, 52, 24, 38, 60, 46, 62, 36, 50, 26, 42, 22, 34, 18, 26, 14,
];

/**
 * Full-screen dark recording experience (#2E121F) with a real live Web Audio
 * waveform while recording (gracefully respects prefers-reduced-motion).
 */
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
  const { t, lang } = useI18n();
  const [status, setStatus] = useState<
    "idle" | "recording" | "transcribing" | "error"
  >("idle");
  const [seconds, setSeconds] = useState(0);
  const [levels, setLevels] = useState<number[]>(IDLE_BARS);
  const [errorKind, setErrorKind] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoFilename, setPhotoFilename] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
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
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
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
      setLevels(IDLE_BARS);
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

  function startWaveformMonitor(stream: MediaStream) {
    if (typeof window === "undefined") return;
    const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);

      const bins = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(bins);
        const next: number[] = [];
        for (let i = 0; i < BAR_COUNT; i += 1) {
          const binIdx = Math.min(bins.length - 1, Math.floor((i / BAR_COUNT) * bins.length));
          const val = bins[binIdx] / 255;
          const height = Math.round(14 + val * 74);
          next.push(height);
        }
        setLevels(next);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      // Fall back to static heights gracefully
    }
  }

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

      savePendingDraft({
        audioDataUrl: dataUrl,
        audioFilename: filename,
        audioMimeType: blob.type || "audio/webm",
        durationSeconds: Math.max(1, Math.round(durationSec)),
        transcript: response.ok ? data.transcript ?? "" : "",
        detectedLanguage: response.ok ? data.language_code ?? null : null,
        photoDataUrl: photoDataUrlRef.current,
        photoFilename: photoFilenameRef.current,
        deliveryMode: defaultDeliveryMode,
        replyToPostId: replyTo?.postId || null,
        replyToCircleId: replyTo?.circleId ?? null,
        replyToText: replyTo?.text ?? null,
      });

      if (!response.ok) {
        setErrorMsg(data.error ?? t.errorGeneric);
        setStatus("error");
        return;
      }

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
        const mimeType = recorder.mimeType || chosen.mimeType || "audio/webm";
        const ext = extensionForMimeType(mimeType);
        const blob = new Blob(chunksRef.current, { type: mimeType });
        cleanupMedia();
        setLevels(IDLE_BARS);

        if (cancelledRef.current || blob.size === 0) return;
        void processAudioBlob(blob, `moment.${ext}`, Math.max(1, elapsed));
      };

      recorder.start(250);
      setStatus("recording");
      startWaveformMonitor(stream);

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

  return (
    <div
      className="fixed inset-0 z-50 flex justify-center bg-desktop-bg/85"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-modal-title"
    >
      <div className="animate-pitaara-sheet-up flex min-h-dvh w-full max-w-[390px] flex-col justify-between bg-dark px-5 pt-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] text-white">
        {/* Top bar */}
        <header className="flex items-center justify-between">
          <button
            type="button"
            onClick={handleCancel}
            aria-label={t.close}
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-dark-line bg-dark-surface text-white transition-colors hover:bg-[#4d2538]"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
          <span className="text-sm font-medium text-dark-muted">
            {status === "recording"
              ? t.recordingLabel
              : status === "transcribing"
              ? t.loading
              : replyTo?.postId
              ? t.reply
              : lang === "hi"
              ? "नई याद"
              : "New moment"}
          </span>
          <span className="h-11 w-11" aria-hidden="true" />
        </header>

        {/* Center stage */}
        {status === "transcribing" ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
            <span className="h-10 w-10 animate-spin rounded-full border-[3px] border-dark-line border-t-marigold" />
            <p className="font-title text-xl font-bold text-white">
              {t.transcribing}
            </p>
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-8 py-6 text-center">
            <div className="space-y-2">
              <h2
                id="record-modal-title"
                className="font-title text-[28px] font-bold leading-[1.2] tracking-[-0.02em] text-white"
              >
                {lang === "hi"
                  ? "आज की क्या ख़ास बात थी?"
                  : "What made today, today?"}
              </h2>
              <p className="text-[15px] text-dark-muted">
                {lang === "hi"
                  ? "किसी भी भाषा में बोलें"
                  : "Speak in any language"}
              </p>
            </div>

            {/* Live Waveform */}
            <div
              className="flex h-[108px] w-full items-center justify-center gap-[5px]"
              aria-hidden="true"
            >
              {levels.map((height, idx) => (
                <span
                  key={idx}
                  className={`w-[5px] rounded-full transition-[height] duration-100 ${
                    status === "recording"
                      ? idx % 3 === 0
                        ? "bg-marigold"
                        : "bg-peach"
                      : "bg-dark-line"
                  }`}
                  style={{ height: `${height}px` }}
                />
              ))}
            </div>

            {/* Timer */}
            <div className="text-[18px] font-semibold tabular-nums">
              <span className="text-white">{formatTimer(seconds)}</span>
              <span className="text-dark-muted"> / {formatTimer(MAX_SECONDS)}</span>
            </div>

            {/* Optional photo preview */}
            {photoDataUrl ? (
              <div className="relative w-full overflow-hidden rounded-[20px] border border-dark-line bg-dark-surface">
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
                  className="absolute top-2.5 right-2.5 cursor-pointer rounded-[12px] bg-dark px-3 py-1 text-xs font-semibold text-white"
                >
                  {t.removePhoto}
                </button>
              </div>
            ) : null}

            {errorMsg ? (
              <div className="w-full space-y-2 rounded-[20px] border border-dark-line bg-dark-surface p-4 text-left text-xs leading-relaxed text-dark-muted">
                <p className="font-bold text-peach">
                  {errorKind === "permission" ? t.micDeniedTitle : errorMsg}
                </p>
                {errorKind === "permission" ? (
                  <>
                    <p>{t.micDeniedChrome}</p>
                    <p>{t.micDeniedSafari}</p>
                  </>
                ) : null}
                <button
                  type="button"
                  onClick={startRecording}
                  className="mt-1 inline-flex h-9 cursor-pointer items-center rounded-[12px] bg-marigold px-4 text-xs font-bold text-ink"
                >
                  {t.tryAgain}
                </button>
              </div>
            ) : null}
          </div>
        )}

        {/* Bottom single main action + subtle secondary controls */}
        {status !== "transcribing" ? (
          <div className="space-y-3">
            <button
              type="button"
              onClick={status === "recording" ? handleDone : startRecording}
              className={`flex h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-[17px] text-[15px] font-bold transition-colors active:scale-[0.98] ${
                status === "recording"
                  ? "bg-marigold text-ink"
                  : "bg-plum text-white hover:bg-plum-hover"
              }`}
            >
              {status === "recording" ? (
                <>
                  <span className="h-3 w-3 rounded-[3px] bg-ink" />
                  <span>{t.done}</span>
                </>
              ) : (
                <>
                  <MicIcon className="h-[18px] w-[18px]" />
                  <span>{t.tapToStart.split(" (")[0]}</span>
                </>
              )}
            </button>

            <div className="flex items-center justify-between gap-2 pt-1">
              <label className="inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[14px] border border-dark-line bg-dark-surface text-xs font-semibold text-white/90 hover:bg-[#4d2538]">
                <ImageIcon className="h-4 w-4" />
                <span>{photoDataUrl ? t.changePhoto : t.photo}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => void handlePhotoUpload(e)}
                  className="sr-only"
                />
              </label>

              <label className="inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[14px] border border-dark-line bg-dark-surface text-xs font-semibold text-white/90 hover:bg-[#4d2538]">
                <UploadIcon className="h-4 w-4" />
                <span>{lang === "hi" ? "ऑडियो चुनें" : "Upload audio"}</span>
                <input
                  type="file"
                  accept="audio/*,.wav,.mp3,.m4a,.aac,.ogg,.webm"
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>
            </div>

            {photoDataUrl && status === "idle" ? (
              <button
                type="button"
                onClick={handleDone}
                className="flex h-[50px] w-full cursor-pointer items-center justify-center rounded-[17px] bg-cream text-[15px] font-bold text-ink"
              >
                {t.next}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
