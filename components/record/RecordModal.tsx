"use client";

import { useRouter } from "next/navigation";
import { type ChangeEvent, useEffect, useRef, useState } from "react";
import { CloseIcon, ImageIcon, MicIcon, UploadIcon } from "@/components/Icons";
import { useI18n } from "@/components/I18nProvider";
import { formatTimer } from "@/lib/format";
import {
  type AudioInputDevice,
  blobToDataUrl,
  extensionForMimeType,
  getRecorderErrorInfo,
  listAudioInputDevices,
  pickSupportedAudioFormat,
  savePendingDraft,
} from "@/lib/recorder";

const MAX_SECONDS = 30;
const BAR_COUNT = 19;
const MIN_BAR_HEIGHT = 8;
const MAX_BAR_HEIGHT = 96;
const BAR_INDICES = Array.from({ length: BAR_COUNT }, (_, i) => i);

/**
 * Exact Record screen from pitaara-ui_(1).html:
 * dark amber gradient (#8A3A0C -> #351503), #3D2732 close circle, #E3C4D4 label,
 * 19 colourful .pitaara-rec-bar bars (#FF8FC3, #FFC22E, #7CC4FF) driven purely by
 * real-time microphone audio (no fake CSS animation), 36px timer,
 * 88px white circle stop/record button with #6B3A50 ring & #B8430A square.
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
  const { t } = useI18n();
  const [status, setStatus] = useState<
    "idle" | "recording" | "transcribing" | "error"
  >("idle");
  const [seconds, setSeconds] = useState(0);
  const [errorKind, setErrorKind] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoFilename, setPhotoFilename] = useState<string | null>(null);
  const [devices, setDevices] = useState<AudioInputDevice[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const secondsRef = useRef(0);
  const startedAtRef = useRef<number | null>(null);
  const cancelledRef = useRef(false);
  const photoDataUrlRef = useRef<string | null>(null);
  const photoFilenameRef = useRef<string | null>(null);

  useEffect(() => {
    photoDataUrlRef.current = photoDataUrl;
    photoFilenameRef.current = photoFilename;
  }, [photoDataUrl, photoFilename]);

  function resetBars() {
    for (let i = 0; i < BAR_COUNT; i += 1) {
      const el = barRefs.current[i];
      if (el) el.style.height = `${MIN_BAR_HEIGHT}px`;
    }
  }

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
    resetBars();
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open || typeof navigator === "undefined" || !navigator.mediaDevices) {
      return;
    }
    let active = true;

    const refreshDevices = async () => {
      const list = await listAudioInputDevices();
      if (!active) return;
      setDevices(list);
      setSelectedDeviceId((prev) =>
        prev && list.some((d) => d.deviceId === prev) ? prev : ""
      );
    };

    void refreshDevices();

    const handleDeviceChange = () => {
      void refreshDevices();
    };
    navigator.mediaDevices.addEventListener?.("devicechange", handleDeviceChange);
    return () => {
      active = false;
      navigator.mediaDevices.removeEventListener?.("devicechange", handleDeviceChange);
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
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256; // 128 frequency bins — sharp resolution in speech range
      analyser.smoothingTimeConstant = 0.65;
      source.connect(analyser);

      const freqBins = new Uint8Array(analyser.frequencyBinCount);
      const timeData = new Uint8Array(analyser.fftSize);
      const center = (BAR_COUNT - 1) / 2;

      const tick = () => {
        analyser.getByteFrequencyData(freqBins);
        analyser.getByteTimeDomainData(timeData);

        // Compute real-time RMS mic loudness (0..1)
        let sumSq = 0;
        for (let i = 0; i < timeData.length; i += 1) {
          const sample = (timeData[i] - 128) / 128;
          sumSq += sample * sample;
        }
        const rms = Math.sqrt(sumSq / timeData.length);
        const loudness = Math.min(1, rms * 3.8);

        // Map lower/mid human voice bins (~100 Hz – 4.5 kHz) symmetrically across 19 bars
        const usableBins = Math.max(BAR_COUNT, Math.min(36, Math.floor(freqBins.length * 0.3)));

        for (let i = 0; i < BAR_COUNT; i += 1) {
          const el = barRefs.current[i];
          if (!el) continue;

          // Center bars track lower vocal fundamentals; outer bars track higher harmonics
          const distFromCenter = Math.abs(i - center) / center; // 0 (center) .. 1 (edge)
          const binStart = Math.floor(distFromCenter * (usableBins - 2));
          const binEnd = Math.min(freqBins.length, binStart + 2);
          let bandSum = 0;
          for (let b = binStart; b < binEnd; b += 1) {
            bandSum += freqBins[b];
          }
          const bandLevel = bandSum / (Math.max(1, binEnd - binStart) * 255);

          // Blend live band energy with overall mic loudness for unmistakable voice reactivity
          const combined = Math.min(1, bandLevel * 0.72 + loudness * 0.45);
          const height = Math.round(
            MIN_BAR_HEIGHT + combined * (MAX_BAR_HEIGHT - MIN_BAR_HEIGHT)
          );
          el.style.height = `${height}px`;
        }

        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    } catch {
      // Leave bars at quiet resting height if Web Audio is unavailable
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

    if (
      typeof window === "undefined" ||
      !window.isSecureContext ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      const info = getRecorderErrorInfo(null);
      setErrorKind(info.kind);
      setErrorMsg(info.message);
      setStatus("error");
      return;
    }

    try {
      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        ...(selectedDeviceId ? { deviceId: { exact: selectedDeviceId } } : {}),
      };

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
      } catch (constraintErr) {
        const name =
          constraintErr && typeof constraintErr === "object" && "name" in constraintErr
            ? String((constraintErr as { name?: unknown }).name)
            : "";
        const shouldRetryDefault =
          name === "OverconstrainedError" ||
          name === "TypeError" ||
          name === "NotFoundError";
        if (!shouldRetryDefault) throw constraintErr;
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (selectedDeviceId) {
          setSelectedDeviceId("");
        }
      }

      if (cancelledRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;

      const audioTrack = stream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.onended = () => {
          if (cancelledRef.current) return;
          if (recorderRef.current && recorderRef.current.state === "recording") {
            cancelledRef.current = true;
            try {
              recorderRef.current.stop();
            } catch {
              // ignore
            }
          }
          cleanupMedia();
          setErrorKind("busy");
          setErrorMsg(
            "Your microphone was disconnected. Reconnect it or pick another microphone."
          );
          setStatus("error");
        };
      }

      // Re-enumerate after permission grant so browsers populate real microphone labels.
      void listAudioInputDevices().then((list) => {
        setDevices(list);
        const activeDeviceId = audioTrack?.getSettings?.().deviceId;
        if (
          !selectedDeviceId &&
          activeDeviceId &&
          list.some((d) => d.deviceId === activeDeviceId)
        ) {
          setSelectedDeviceId(activeDeviceId);
        }
      });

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
        const wallElapsed =
          startedAtRef.current !== null
            ? (Date.now() - startedAtRef.current) / 1000
            : secondsRef.current;
        const elapsed = Math.max(secondsRef.current, wallElapsed);
        startedAtRef.current = null;
        const rawMimeType = recorder.mimeType || chosen.mimeType || "audio/webm";
        const mimeType = rawMimeType.split(";")[0].trim().toLowerCase() || "audio/webm";
        const ext = extensionForMimeType(mimeType);
        const blob = new Blob(chunksRef.current, { type: mimeType });
        cleanupMedia();

        if (cancelledRef.current) return;
        if (blob.size === 0) {
          setErrorKind("missing");
          setErrorMsg(
            "No audio was captured. Try another microphone or upload an audio file."
          );
          setStatus("error");
          return;
        }
        void processAudioBlob(blob, `moment.${ext}`, Math.max(1, elapsed));
      };

      startedAtRef.current = Date.now();
      recorder.start(250);
      setStatus("recording");
      startWaveformMonitor(stream);

      timerRef.current = setInterval(() => {
        const nextSec =
          startedAtRef.current !== null
            ? Math.min(MAX_SECONDS, Math.floor((Date.now() - startedAtRef.current) / 1000))
            : secondsRef.current + 1;
        secondsRef.current = nextSec;
        setSeconds(nextSec);
        if (nextSec >= MAX_SECONDS) {
          if (recorderRef.current && recorderRef.current.state === "recording") {
            recorderRef.current.stop();
          }
        }
      }, 250);
    } catch (err) {
      cleanupMedia();
      void listAudioInputDevices().then(setDevices);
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
    if (status === "idle") {
      void startRecording();
    }
  }

  function handleTypeInstead() {
    savePendingDraft({
      audioDataUrl: null,
      audioFilename: null,
      audioMimeType: null,
      durationSeconds: 0,
      transcript: "",
      detectedLanguage: null,
      photoDataUrl: photoDataUrlRef.current,
      photoFilename: photoFilenameRef.current,
      deliveryMode: defaultDeliveryMode,
      replyToPostId: replyTo?.postId || null,
      replyToCircleId: replyTo?.circleId ?? null,
      replyToText: replyTo?.text ?? null,
    });
    handleCancel();
    router.push("/record/check");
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
      className="fixed inset-0 z-50 flex justify-center bg-black/40"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-modal-title"
    >
      <div className="pitaara-dark-wash flex h-dvh w-full max-w-[390px] flex-col overflow-hidden text-white">
        <header className="flex flex-none items-center justify-between p-5">
          <button
            type="button"
            onClick={handleCancel}
            aria-label="Close"
            className="flex h-[44px] w-[44px] flex-none cursor-pointer items-center justify-center rounded-full border border-[#3D2732] bg-[#3D2732] p-0 text-white"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
          <span className="text-[15px] text-[#E3C4D4]">
            {status === "transcribing" ? t.transcribing : "Recording"}
          </span>
          <span className="w-[44px]" aria-hidden="true" />
        </header>

        {status === "transcribing" ? (
          <main className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 overflow-y-auto px-5 pb-12 text-center">
            <span className="h-10 w-10 animate-spin rounded-full border-[3px] border-[#6B3A50] border-t-[#FFC22E]" />
            <h1 className="m-0 text-[24px] font-extrabold text-white">
              {t.transcribing}
            </h1>
          </main>
        ) : (
          <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pt-1 pb-3">
            <div className="my-auto flex flex-col gap-[24px]">
            <div className="text-center">
              <h1
                id="record-modal-title"
                className="m-0 text-[28px] font-extrabold leading-[1.25] text-white"
              >
                {t.whatMadeToday}
              </h1>
              <p className="mt-2 text-[15px] leading-[1.5] text-white/72">
                {t.speakInAnyLanguage}
              </p>
            </div>

            <div
              aria-hidden="true"
              className="flex h-[110px] items-center justify-center gap-[6px]"
            >
              {BAR_INDICES.map((idx) => (
                <span
                  key={idx}
                  ref={(el) => {
                    barRefs.current[idx] = el;
                  }}
                  className={`pitaara-rec-bar w-[5px] rounded-[3px] ${
                    status === "recording" ? "opacity-100" : "opacity-45"
                  }`}
                  style={{ height: `${MIN_BAR_HEIGHT}px` }}
                />
              ))}
            </div>

            <div className="text-center text-[36px] font-bold tabular-nums leading-none">
              {formatTimer(seconds)}{" "}
              <span className="text-[16px] opacity-60">
                / {formatTimer(MAX_SECONDS)}
              </span>
            </div>

            {photoDataUrl ? (
              <div className="relative overflow-hidden rounded-[18px] border border-[#6B3A50]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoDataUrl}
                  alt="Selected photo"
                  className="h-24 w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => {
                    setPhotoDataUrl(null);
                    setPhotoFilename(null);
                  }}
                  className="absolute top-2 right-2 cursor-pointer rounded-[10px] bg-[#351503] px-2.5 py-1 text-[12px] font-semibold text-white"
                >
                  {t.removePhoto}
                </button>
              </div>
            ) : null}

            {status !== "recording" &&
            (() => {
              const selectable = devices.filter((d) => d.deviceId.length > 0);
              return selectable.length > 1 || (status === "error" && selectable.length > 0) ? (
                <div className="flex flex-col gap-1.5 px-1">
                  <label
                    htmlFor="record-mic-select"
                    className="text-center text-[12px] font-medium text-[#E3C4D4]"
                  >
                    Microphone
                  </label>
                  <select
                    id="record-mic-select"
                    value={selectedDeviceId}
                    onChange={(e) => setSelectedDeviceId(e.target.value)}
                    className="h-[44px] w-full rounded-[14px] border border-[#6B3A50] bg-[#3D2732] px-3 text-[13px] font-medium text-[#E3C4D4] focus:border-[#FFC22E] focus:outline-none"
                  >
                    <option value="">System default microphone</option>
                    {selectable.map((device) => (
                      <option key={device.deviceId} value={device.deviceId}>
                        {device.label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null;
            })()}

            {errorMsg ? (
              <div className="space-y-2 rounded-[18px] border border-[#6B3A50] bg-[#3D2732] p-4 text-left text-[13px] text-[#E3C4D4]">
                <p className="break-words font-bold text-[#FFC22E]">
                  {errorKind === "permission" ? t.micDeniedTitle : errorMsg}
                </p>
                {errorKind === "permission" ? (
                  <>
                    <p>{t.micDeniedChrome}</p>
                    <p>{t.micDeniedSafari}</p>
                  </>
                ) : errorKind === "missing" ? (
                  <p className="text-[12px] leading-relaxed text-[#E3C4D4]/85">
                    Inputs visible to this browser: {devices.length}. Check your
                    browser microphone setting (e.g.{" "}
                    <span className="font-mono">
                      brave://settings/content/microphone
                    </span>{" "}
                    or{" "}
                    <span className="font-mono">
                      chrome://settings/content/microphone
                    </span>
                    ) and your OS Privacy &amp; Sound Input settings.
                  </p>
                ) : null}
                <button
                  type="button"
                  onClick={startRecording}
                  className="mt-1 cursor-pointer rounded-[10px] bg-[#FFC22E] px-3.5 py-1.5 text-[13px] font-bold text-[#2A0B1E]"
                >
                  {t.tryAgain}
                </button>
              </div>
            ) : null}
            </div>
          </main>
        )}

        {status !== "transcribing" ? (
          <div className="flex flex-none flex-col gap-[10px] px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
            <button
              type="button"
              onClick={handleDone}
              aria-label={status === "recording" ? "Stop recording" : "Start recording"}
              className="flex h-[88px] w-[88px] flex-none cursor-pointer items-center justify-center self-center rounded-full border-[6px] border-[#6B3A50] bg-white p-0"
            >
              {status === "recording" ? (
                <span className="block h-[26px] w-[26px] rounded-[6px] bg-[#B8430A]" />
              ) : (
                <MicIcon className="h-[34px] w-[34px] text-[#B8430A]" />
              )}
            </button>

            <button
              type="button"
              onClick={handleTypeInstead}
              className="min-h-[52px] cursor-pointer rounded-[14px] border-0 bg-transparent px-5 text-[15px] font-semibold text-white"
            >
              {t.typeInstead}
            </button>

            <div className="flex items-center justify-center gap-4 text-[12px] text-[#E3C4D4]">
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <ImageIcon className="h-4 w-4" />
                <span>{photoDataUrl ? "Change photo" : "Add photo"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => void handlePhotoUpload(e)}
                  className="sr-only"
                />
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <UploadIcon className="h-4 w-4" />
                <span>Upload audio</span>
                <input
                  type="file"
                  accept="audio/*,.wav,.mp3,.m4a,.aac,.ogg,.webm"
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
