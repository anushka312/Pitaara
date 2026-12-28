/**
 * Cross-browser audio recording helpers (Chrome/Android + iPhone Safari).
 * Also passes a pending recorded draft cleanly between the Record modal,
 * Check & Edit screen, and Send To page via sessionStorage.
 */

export interface AudioFormatChoice {
  mimeType: string;
  extension: string;
}

const PREFERRED_FORMATS: AudioFormatChoice[] = [
  // Chrome, Edge, Android, Firefox
  { mimeType: "audio/webm;codecs=opus", extension: "webm" },
  { mimeType: "audio/webm", extension: "webm" },
  { mimeType: "audio/ogg;codecs=opus", extension: "ogg" },
  // iPhone / iPad Safari (iOS 14.3+)
  { mimeType: "audio/mp4;codecs=mp4a.40.2", extension: "m4a" },
  { mimeType: "audio/mp4", extension: "m4a" },
  { mimeType: "audio/aac", extension: "aac" },
];

export function pickSupportedAudioFormat(): AudioFormatChoice {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") {
    return { mimeType: "audio/webm", extension: "webm" };
  }
  if (typeof MediaRecorder.isTypeSupported !== "function") {
    // Older Safari fallback
    return { mimeType: "audio/mp4", extension: "m4a" };
  }
  for (const choice of PREFERRED_FORMATS) {
    if (MediaRecorder.isTypeSupported(choice.mimeType)) {
      return choice;
    }
  }
  return { mimeType: "", extension: "webm" };
}

export function extensionForMimeType(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes("mp4") || lower.includes("m4a")) return "m4a";
  if (lower.includes("aac")) return "aac";
  if (lower.includes("webm")) return "webm";
  if (lower.includes("ogg") || lower.includes("opus")) return "ogg";
  if (lower.includes("wav")) return "wav";
  if (lower.includes("mpeg") || lower.includes("mp3")) return "mp3";
  return "webm";
}

export interface AudioInputDevice {
  deviceId: string;
  label: string;
}

export async function listAudioInputDevices(): Promise<AudioInputDevice[]> {
  if (
    typeof window === "undefined" ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.enumerateDevices !== "function"
  ) {
    return [];
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === "audioinput")
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label?.trim() || `Microphone ${idx + 1}`,
      }));
  } catch {
    return [];
  }
}

export function getRecorderErrorInfo(error: unknown): {
  kind: "permission" | "missing" | "busy" | "unsupported" | "generic";
  message: string;
} {
  if (typeof window === "undefined") {
    return {
      kind: "unsupported",
      message: "Recording is only available in the browser.",
    };
  }
  if (!window.isSecureContext) {
    return {
      kind: "unsupported",
      message:
        "Microphone access requires HTTPS or http://localhost. Open Pitaara on localhost or HTTPS to record.",
    };
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    return {
      kind: "unsupported",
      message:
        "This browser cannot record audio directly. Try Chrome, Safari on iPhone, or upload an audio file instead.",
    };
  }
  const errName =
    error && typeof error === "object" && "name" in error
      ? String((error as { name?: unknown }).name)
      : "";
  if (
    errName === "NotAllowedError" ||
    errName === "PermissionDeniedError" ||
    errName === "SecurityError"
  ) {
    return { kind: "permission", message: "Microphone permission was denied." };
  }
  if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
    return {
      kind: "missing",
      message:
        "No microphone detected. Check your browser/OS audio input or upload an audio file instead.",
    };
  }
  if (
    errName === "NotReadableError" ||
    errName === "TrackStartError" ||
    errName === "AbortError"
  ) {
    return {
      kind: "busy",
      message: "Your microphone is busy or disconnected. Close other apps and try again.",
    };
  }
  if (errName === "OverconstrainedError") {
    return {
      kind: "missing",
      message:
        "The selected microphone is unavailable. Pick another microphone or click Retry.",
    };
  }
  return {
    kind: "generic",
    message: "Could not start recording. Please try again or upload an audio file.",
  };
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read file."));
    };
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(blob);
  });
}

export function dataUrlToFile(dataUrl: string, filename: string): File {
  const [header, base64] = dataUrl.split(",");
  const mimeMatch = /^data:([^;]+)/.exec(header ?? "");
  const mimeType = mimeMatch?.[1] || "audio/webm";
  const binary = atob(base64 ?? "");
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], filename, { type: mimeType });
}

export interface PendingMomentDraft {
  audioDataUrl?: string | null;
  audioFilename?: string | null;
  audioMimeType?: string | null;
  durationSeconds?: number;
  transcript: string;
  detectedLanguage?: string | null;
  photoDataUrl?: string | null;
  photoFilename?: string | null;
  replyToPostId?: string | null;
  replyToCircleId?: string | null;
  replyToText?: string | null;
  deliveryMode?: "now" | "recap";
}

const DRAFT_KEY = "pitaara_pending_moment";

export function savePendingDraft(draft: PendingMomentDraft): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // If photo makes sessionStorage exceed quota, retry without photoDataUrl.
    try {
      sessionStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({ ...draft, photoDataUrl: null, photoFilename: null })
      );
    } catch {
      // ignore
    }
  }
}

export function loadPendingDraft(): PendingMomentDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PendingMomentDraft;
  } catch {
    return null;
  }
}

export function clearPendingDraft(): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // ignore
  }
}
