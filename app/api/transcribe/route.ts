import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/server";
import {
  MAX_AUDIO_BYTES,
  MAX_AUDIO_DURATION_SECONDS,
  SUPPORTED_STT_LANGUAGES,
  SarvamApiError,
  type SarvamSttLanguage,
  transcribeAudio,
} from "@/lib/sarvam";

import { isValidAudioFile } from "@/lib/validation";

/**
 * Lightweight RIFF/WAVE duration check so oversized WAV clips are rejected
 * immediately before calling Sarvam. Non-WAV formats are checked via the
 * optional duration_seconds field and by Sarvam's 30-second REST API limit.
 */
async function getWavDurationSeconds(file: File): Promise<number | null> {
  const nameIsWav = file.name.toLowerCase().endsWith(".wav");
  const typeIsWav = file.type.includes("wav");
  if (!nameIsWav && !typeIsWav) return null;

  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.length < 44) return null;
  if (buffer.toString("ascii", 0, 4) !== "RIFF") return null;
  if (buffer.toString("ascii", 8, 12) !== "WAVE") return null;

  let offset = 12;
  let byteRate: number | null = null;
  let dataSize: number | null = null;

  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.toString("ascii", offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const chunkStart = offset + 8;

    if (chunkId === "fmt " && chunkSize >= 16 && chunkStart + 12 <= buffer.length) {
      byteRate = buffer.readUInt32LE(chunkStart + 8);
    } else if (chunkId === "data") {
      dataSize = chunkSize;
      break;
    }

    offset = chunkStart + chunkSize + (chunkSize % 2);
  }

  if (!byteRate || !dataSize) return null;
  return dataSize / byteRate;
}

/**
 * POST /api/transcribe
 * Accepts multipart/form-data with:
 * - file: audio clip (max 10 MB, max 30 seconds)
 * - language_code (optional): BCP-47 code or "unknown" (default)
 * - duration_seconds (optional): client-measured duration hint
 */
export async function POST(request: Request) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("multipart/form-data")) {
    return NextResponse.json(
      { error: "Please upload audio using multipart/form-data with a 'file' field." },
      { status: 400 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Could not read the uploaded form data." },
      { status: 400 }
    );
  }

  const fileEntry = formData.get("file");
  if (!(fileEntry instanceof File)) {
    return NextResponse.json(
      { error: "Missing audio file. Include it under the form field 'file'." },
      { status: 400 }
    );
  }

  if (fileEntry.size === 0) {
    return NextResponse.json(
      { error: "The uploaded audio file is empty." },
      { status: 400 }
    );
  }

  if (fileEntry.size > MAX_AUDIO_BYTES) {
    return NextResponse.json(
      { error: "Audio file is too large. Please keep uploads under 10 MB." },
      { status: 413 }
    );
  }

  if (!isValidAudioFile(fileEntry)) {
    return NextResponse.json(
      {
        error:
          "Unsupported audio format. Please upload WAV, MP3, M4A, AAC, OGG, OPUS, FLAC, or WebM.",
      },
      { status: 400 }
    );
  }

  // Check client-reported duration hint if supplied
  const durationRaw = formData.get("duration_seconds");
  if (typeof durationRaw === "string" && durationRaw.trim() !== "") {
    const duration = Number(durationRaw);
    if (!Number.isFinite(duration) || duration <= 0) {
      return NextResponse.json(
        { error: "duration_seconds must be a positive number." },
        { status: 400 }
      );
    }
    if (duration > MAX_AUDIO_DURATION_SECONDS) {
      return NextResponse.json(
        {
          error: `Audio clip is too long (${duration.toFixed(1)}s). Maximum length is ${MAX_AUDIO_DURATION_SECONDS} seconds.`,
        },
        { status: 400 }
      );
    }
  }

  // Also check WAV header directly on the server
  const wavDuration = await getWavDurationSeconds(fileEntry);
  if (wavDuration !== null && wavDuration > MAX_AUDIO_DURATION_SECONDS + 0.1) {
    return NextResponse.json(
      {
        error: `Audio clip is too long (${wavDuration.toFixed(1)}s). Maximum length is ${MAX_AUDIO_DURATION_SECONDS} seconds.`,
      },
      { status: 400 }
    );
  }

  // Validate optional language_code
  const languageRaw = formData.get("language_code");
  let languageCode: SarvamSttLanguage = "unknown";
  if (typeof languageRaw === "string" && languageRaw.trim() !== "") {
    const candidate = languageRaw.trim() as SarvamSttLanguage;
    if (!SUPPORTED_STT_LANGUAGES.includes(candidate)) {
      return NextResponse.json(
        {
          error: `Unsupported language_code "${candidate}". Use a valid BCP-47 code or "unknown" to auto-detect.`,
        },
        { status: 400 }
      );
    }
    languageCode = candidate;
  }

  // Optional keyterms (saaras:v4 supports up to 50 terms, 64 chars each)
  const keytermsRaw = formData.getAll("keyterms");
  const keyterms = keytermsRaw
    .flatMap((entry) => (typeof entry === "string" ? entry.split(",") : []))
    .map((term) => term.trim())
    .filter((term) => term.length > 0 && term.length <= 64)
    .slice(0, 50);

  try {
    const result = await transcribeAudio({
      file: fileEntry,
      languageCode,
      keyterms: keyterms.length > 0 ? keyterms : undefined,
    });
    return NextResponse.json({
      transcript: result.transcript,
      language_code: result.languageCode,
      language_probability: result.languageProbability,
      request_id: result.requestId,
    });
  } catch (error) {
    if (error instanceof SarvamApiError) {
      return NextResponse.json(
        { error: error.message, request_id: error.requestId ?? null },
        { status: error.status }
      );
    }
    console.error("Unexpected /api/transcribe error:", error);
    return NextResponse.json(
      { error: "Something went wrong while transcribing the audio." },
      { status: 500 }
    );
  }
}
