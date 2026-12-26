import "server-only";

/**
 * Server-only Sarvam AI client helpers.
 * Never import this file from a Client Component — it reads SARVAM_API_KEY.
 *
 * Verified against Sarvam API docs (Dec 2026):
 * - STT:  POST https://api.sarvam.ai/speech-to-text     (model: saaras:v4, mode: codemix, <= 30s)
 * - LLM:  POST https://api.sarvam.ai/v1/chat/completions (model: sarvam-105b)
 * - TTS:  POST https://api.sarvam.ai/text-to-speech      (model: bulbul:v4-flash, pace: 0.5–2.0)
 */

export const SARVAM_API_BASE_URL = "https://api.sarvam.ai";

export const SARVAM_STT_MODEL = "saaras:v4";
export const SARVAM_STT_MODE = "codemix";
export const SARVAM_LLM_MODEL = "sarvam-105b";
export const SARVAM_TTS_MODEL = "bulbul:v4-flash";

export const MAX_AUDIO_DURATION_SECONDS = 30;
export const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_REWRITE_INPUT_CHARS = 4000;
export const MAX_TTS_TEXT_CHARS = 2500;

export const SUPPORTED_STT_LANGUAGES = [
  "unknown",
  "hi-IN",
  "bn-IN",
  "kn-IN",
  "ml-IN",
  "mr-IN",
  "od-IN",
  "pa-IN",
  "ta-IN",
  "te-IN",
  "en-IN",
  "gu-IN",
  "as-IN",
  "ur-IN",
  "ne-IN",
  "kok-IN",
  "ks-IN",
  "sd-IN",
  "sa-IN",
  "sat-IN",
  "mni-IN",
  "brx-IN",
  "mai-IN",
  "doi-IN",
] as const;

export type SarvamSttLanguage = (typeof SUPPORTED_STT_LANGUAGES)[number];

export const SUPPORTED_TTS_LANGUAGES = [
  "hi-IN",
  "bn-IN",
  "ta-IN",
  "te-IN",
  "gu-IN",
  "kn-IN",
  "ml-IN",
  "mr-IN",
  "pa-IN",
  "od-IN",
  "en-IN",
] as const;

export type SarvamTtsLanguage = (typeof SUPPORTED_TTS_LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<string, string> = {
  "en-IN": "English (India)",
  "hi-IN": "Hindi",
  "bn-IN": "Bengali",
  "gu-IN": "Gujarati",
  "kn-IN": "Kannada",
  "ml-IN": "Malayalam",
  "mr-IN": "Marathi",
  "od-IN": "Odia",
  "pa-IN": "Punjabi",
  "ta-IN": "Tamil",
  "te-IN": "Telugu",
  "as-IN": "Assamese",
  "ur-IN": "Urdu",
  "ne-IN": "Nepali",
  "kok-IN": "Konkani",
  "ks-IN": "Kashmiri",
  "sd-IN": "Sindhi",
  "sa-IN": "Sanskrit",
  "sat-IN": "Santali",
  "mni-IN": "Manipuri",
  "brx-IN": "Bodo",
  "mai-IN": "Maithili",
  "doi-IN": "Dogri",
};

/**
 * Verified bulbul:v4-flash persona speaker IDs from Sarvam's Voices docs.
 * Used as sensible defaults until a listener chooses a custom voice.
 */
const DEFAULT_SPEAKER_BY_LANGUAGE: Partial<Record<SarvamTtsLanguage, string>> = {
  "hi-IN": "roopa_hi_companion",
  "en-IN": "sanchita_en_companion",
};

export const DEFAULT_TTS_SPEAKER = "shubh_enhi_companion";

export type SarvamAudioCodec =
  | "wav"
  | "mp3"
  | "aac"
  | "flac"
  | "linear16"
  | "mulaw"
  | "alaw"
  | "opus";

const AUDIO_CONTENT_TYPE_BY_CODEC: Record<SarvamAudioCodec, string> = {
  wav: "audio/wav",
  mp3: "audio/mpeg",
  aac: "audio/aac",
  flac: "audio/flac",
  linear16: "audio/L16",
  mulaw: "audio/basic",
  alaw: "audio/basic",
  opus: "audio/opus",
};

const VALID_SAMPLE_RATES = new Set([
  8000, 16000, 22050, 24000, 32000, 44100, 48000,
]);
const VALID_OPUS_SAMPLE_RATES = new Set([8000, 16000, 24000, 48000]);

export class SarvamApiError extends Error {
  status: number;
  requestId?: string;

  constructor(message: string, status = 502, requestId?: string) {
    super(message);
    this.name = "SarvamApiError";
    this.status = status;
    this.requestId = requestId;
  }
}

export function getSarvamApiKey(): string {
  const apiKey = process.env.SARVAM_API_KEY;
  if (!apiKey) {
    throw new SarvamApiError(
      "Sarvam API key is not configured on the server (missing SARVAM_API_KEY).",
      500
    );
  }
  return apiKey;
}

/**
 * Auth header for JSON endpoints. For FormData uploads, pass only
 * api-subscription-key so fetch can attach the multipart boundary.
 */
export function createSarvamHeaders(): HeadersInit {
  return {
    "api-subscription-key": getSarvamApiKey(),
    "Content-Type": "application/json",
  };
}

function parseErrorBody(rawText: string): { message: string; requestId?: string } {
  try {
    const parsed = JSON.parse(rawText) as {
      error?: { message?: string; request_id?: string };
      message?: string;
      detail?: string;
      request_id?: string;
    };
    const message =
      parsed.error?.message ||
      parsed.message ||
      parsed.detail ||
      "Sarvam request failed.";
    const requestId = parsed.error?.request_id || parsed.request_id;
    return { message, requestId };
  } catch {
    return { message: rawText.slice(0, 200) || "Sarvam request failed." };
  }
}

function friendlySarvamError(status: number, message: string, requestId?: string) {
  if (status === 400) {
    return new SarvamApiError(message, 400, requestId);
  }
  if (status === 402) {
    return new SarvamApiError(
      "Sarvam account needs credits before processing this request.",
      402,
      requestId
    );
  }
  if (status === 403) {
    return new SarvamApiError(
      "Sarvam rejected the API key. Double-check SARVAM_API_KEY in .env.local.",
      403,
      requestId
    );
  }
  if (status === 429) {
    return new SarvamApiError(
      "Too many requests to Sarvam right now. Please try again in a moment.",
      429,
      requestId
    );
  }
  return new SarvamApiError(message, status >= 400 ? status : 502, requestId);
}

/**
 * Step 1: Speech-to-text with saaras:v4 in codemix mode (max 30 seconds).
 */
export interface TranscribeAudioInput {
  file: File;
  languageCode?: SarvamSttLanguage;
}

export interface TranscribeAudioResult {
  requestId: string | null;
  transcript: string;
  languageCode: string | null;
  languageProbability: number | null;
}

export async function transcribeAudio({
  file,
  languageCode = "unknown",
}: TranscribeAudioInput): Promise<TranscribeAudioResult> {
  const formData = new FormData();
  formData.append("file", file, file.name || "audio.webm");
  formData.append("model", SARVAM_STT_MODEL);
  formData.append("mode", SARVAM_STT_MODE);
  formData.append("language_code", languageCode);

  const response = await fetch(`${SARVAM_API_BASE_URL}/speech-to-text`, {
    method: "POST",
    headers: {
      "api-subscription-key": getSarvamApiKey(),
    },
    body: formData,
  });

  if (!response.ok) {
    const { message, requestId } = parseErrorBody(await response.text());
    throw friendlySarvamError(response.status, message, requestId);
  }

  const data = (await response.json()) as {
    request_id?: string | null;
    transcript?: string;
    language_code?: string | null;
    language_probability?: number | null;
  };

  return {
    requestId: data.request_id ?? null,
    transcript: (data.transcript ?? "").trim(),
    languageCode: data.language_code ?? null,
    languageProbability: data.language_probability ?? null,
  };
}

/**
 * Step 2: Rewrite directly into the listener's language and style using sarvam-105b.
 * Explains jargon, expands short forms from context, and adds nothing new.
 */
export interface RewriteMomentInput {
  text: string;
  targetLanguage: string;
  style: string;
  sourceLanguage?: string | null;
}

export interface RewriteMomentResult {
  requestId: string | null;
  text: string;
  model: string;
}

export async function rewriteMoment({
  text,
  targetLanguage,
  style,
  sourceLanguage,
}: RewriteMomentInput): Promise<RewriteMomentResult> {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new SarvamApiError("Text to rewrite cannot be empty.", 400);
  }
  if (trimmed.length > MAX_REWRITE_INPUT_CHARS) {
    throw new SarvamApiError(
      `Text is too long to rewrite (max ${MAX_REWRITE_INPUT_CHARS} characters).`,
      400
    );
  }

  const targetLabel = LANGUAGE_LABELS[targetLanguage] ?? targetLanguage;
  const sourceLabel = sourceLanguage
    ? LANGUAGE_LABELS[sourceLanguage] ?? sourceLanguage
    : "auto-detected";

  const systemPrompt = [
    `You rewrite short family and friend messages for a listener who prefers ${targetLabel} (${targetLanguage}) in a "${style}" style.`,
    "Rules:",
    "1. Write directly in the listener's language and style. Do NOT add introductions, explanations about your edit, labels, or quotation marks.",
    "2. If there is technical jargon, explain it briefly and naturally in everyday words.",
    "3. Expand short forms, abbreviations, or slang using context (for example, 'tmrw' -> tomorrow, 'doc' -> doctor or document depending on context).",
    "4. Add NOTHING that is not in the original message. Keep names, numbers, dates, feelings, and facts faithful.",
    "5. Keep it concise, natural to read aloud, and warm.",
  ].join("\n");

  const userPrompt = `Source language: ${sourceLabel}\nMessage:\n${trimmed}`;

  const response = await fetch(`${SARVAM_API_BASE_URL}/v1/chat/completions`, {
    method: "POST",
    headers: createSarvamHeaders(),
    body: JSON.stringify({
      model: SARVAM_LLM_MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      reasoning_effort: null,
      temperature: 0.3,
      max_tokens: 1024,
    }),
  });

  if (!response.ok) {
    const { message, requestId } = parseErrorBody(await response.text());
    throw friendlySarvamError(response.status, message, requestId);
  }

  const data = (await response.json()) as {
    id?: string;
    model?: string;
    choices?: Array<{
      message?: {
        content?: string | null;
      };
    }>;
  };

  const rewritten = data.choices?.[0]?.message?.content?.trim();
  if (!rewritten) {
    throw new SarvamApiError(
      "Sarvam returned an empty rewrite response.",
      502,
      data.id
    );
  }

  return {
    requestId: data.id ?? null,
    text: rewritten,
    model: data.model ?? SARVAM_LLM_MODEL,
  };
}

/**
 * Step 3: Convert text to speech with bulbul:v4-flash and the listener's pace.
 * Returns base64 audio plus a decoded Buffer ready to store in private Supabase Storage.
 */
export interface SynthesizeSpeechInput {
  text: string;
  languageCode: SarvamTtsLanguage;
  pace?: number;
  speaker?: string;
  outputCodec?: SarvamAudioCodec;
  sampleRate?: number;
}

export interface SynthesizeSpeechResult {
  requestId: string | null;
  audioBase64: string;
  audioBuffer: Buffer;
  contentType: string;
  codec: SarvamAudioCodec;
  sampleRate: number;
  speaker: string;
}

export async function synthesizeSpeech({
  text,
  languageCode,
  pace = 1.0,
  speaker,
  outputCodec = "mp3",
  sampleRate = 24000,
}: SynthesizeSpeechInput): Promise<SynthesizeSpeechResult> {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new SarvamApiError("Text for speech cannot be empty.", 400);
  }
  if (trimmed.length > MAX_TTS_TEXT_CHARS) {
    throw new SarvamApiError(
      `Text is too long for speech synthesis (max ${MAX_TTS_TEXT_CHARS} characters).`,
      400
    );
  }
  if (!SUPPORTED_TTS_LANGUAGES.includes(languageCode)) {
    throw new SarvamApiError(
      `Unsupported speech language "${languageCode}". Supported: ${SUPPORTED_TTS_LANGUAGES.join(", ")}.`,
      400
    );
  }
  if (!Number.isFinite(pace) || pace < 0.5 || pace > 2.0) {
    throw new SarvamApiError(
      "Speech pace must be a number between 0.5 and 2.0.",
      400
    );
  }
  if (!VALID_SAMPLE_RATES.has(sampleRate)) {
    throw new SarvamApiError(
      `Unsupported sample rate ${sampleRate}. Allowed: ${Array.from(VALID_SAMPLE_RATES).join(", ")}.`,
      400
    );
  }
  if (outputCodec === "opus" && !VALID_OPUS_SAMPLE_RATES.has(sampleRate)) {
    throw new SarvamApiError(
      "Opus output requires sampleRate 8000, 16000, 24000, or 48000.",
      400
    );
  }

  const chosenSpeaker =
    speaker?.trim().toLowerCase() ||
    DEFAULT_SPEAKER_BY_LANGUAGE[languageCode] ||
    DEFAULT_TTS_SPEAKER;

  const response = await fetch(`${SARVAM_API_BASE_URL}/text-to-speech`, {
    method: "POST",
    headers: createSarvamHeaders(),
    body: JSON.stringify({
      text: trimmed,
      language_code: languageCode,
      model: SARVAM_TTS_MODEL,
      speaker: chosenSpeaker,
      pace,
      output_audio_codec: outputCodec,
      speech_sample_rate: sampleRate,
      enable_preprocessing: true,
    }),
  });

  if (!response.ok) {
    const { message, requestId } = parseErrorBody(await response.text());
    throw friendlySarvamError(response.status, message, requestId);
  }

  const data = (await response.json()) as {
    request_id?: string | null;
    audios?: string[];
  };

  const audioBase64 = data.audios?.[0];
  if (!audioBase64) {
    throw new SarvamApiError(
      "Sarvam returned no audio data.",
      502,
      data.request_id ?? undefined
    );
  }

  return {
    requestId: data.request_id ?? null,
    audioBase64,
    audioBuffer: Buffer.from(audioBase64, "base64"),
    contentType: AUDIO_CONTENT_TYPE_BY_CODEC[outputCodec],
    codec: outputCodec,
    sampleRate,
    speaker: chosenSpeaker,
  };
}
