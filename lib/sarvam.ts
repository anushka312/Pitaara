import "server-only";
import {
  DEFAULT_TTS_SPEAKER,
  LANGUAGE_LABELS,
  MAX_AUDIO_BYTES,
  MAX_AUDIO_DURATION_SECONDS,
  MAX_MAYURA_INPUT_CHARS,
  MAX_REWRITE_INPUT_CHARS,
  MAX_TTS_TEXT_CHARS,
  SARVAM_API_BASE_URL,
  SARVAM_LLM_MODEL,
  SARVAM_STT_MODE,
  SARVAM_STT_MODEL,
  SARVAM_TRANSLATE_FALLBACK_MODEL,
  SARVAM_TTS_MODEL,
  SUPPORTED_STT_LANGUAGES,
  SUPPORTED_TTS_LANGUAGES,
  type MayuraMode,
  type SarvamSttLanguage,
  type SarvamTtsLanguage,
  buildRewriteSystemPrompt,
  mapStyleToMayuraMode,
  normalizeMayuraSourceLanguage,
  normalizeSpeakerGender,
  pickDefaultSpeaker,
  splitTextIntoChunks,
} from "@/lib/sarvam-helpers";

/**
 * Server-only Sarvam AI client helpers.
 * Never import this file from a Client Component — it reads SARVAM_API_KEY.
 *
 * Verified against Sarvam API docs (Dec 2026) — see docs/sarvam-notes.md:
 * - STT:      POST https://api.sarvam.ai/speech-to-text      (saaras:v4, mode: codemix, <= 30s)
 * - LLM:      POST https://api.sarvam.ai/v2/chat/completions (sarvam-105b, reasoning_effort: null)
 * - Fallback: POST https://api.sarvam.ai/translate           (mayura:v1, <= 1000 chars per chunk)
 * - TTS:      POST https://api.sarvam.ai/text-to-speech      (bulbul:v4-flash, pace: 0.5–2.0)
 */

export {
  DEFAULT_TTS_SPEAKER,
  LANGUAGE_LABELS,
  MAX_AUDIO_BYTES,
  MAX_AUDIO_DURATION_SECONDS,
  MAX_MAYURA_INPUT_CHARS,
  MAX_REWRITE_INPUT_CHARS,
  MAX_TTS_TEXT_CHARS,
  SARVAM_API_BASE_URL,
  SARVAM_LLM_MODEL,
  SARVAM_STT_MODE,
  SARVAM_STT_MODEL,
  SARVAM_TRANSLATE_FALLBACK_MODEL,
  SARVAM_TTS_MODEL,
  SUPPORTED_STT_LANGUAGES,
  SUPPORTED_TTS_LANGUAGES,
  pickDefaultSpeaker,
  type MayuraMode,
  type SarvamSttLanguage,
  type SarvamTtsLanguage,
};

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

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  maxRetries = 2
): Promise<Response> {
  let attempt = 0;
  while (true) {
    const response = await fetch(url, init);
    if ((response.status === 429 || response.status === 503) && attempt < maxRetries) {
      const waitMs = 400 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      attempt += 1;
      continue;
    }
    return response;
  }
}

/**
 * Step 1: Speech-to-text with saaras:v4 in codemix mode (max 30 seconds).
 */
export interface TranscribeAudioInput {
  file: File;
  languageCode?: SarvamSttLanguage;
  keyterms?: string[];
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
  keyterms,
}: TranscribeAudioInput): Promise<TranscribeAudioResult> {
  const formData = new FormData();
  formData.append("file", file, file.name || "audio.webm");
  formData.append("model", SARVAM_STT_MODEL);
  formData.append("mode", SARVAM_STT_MODE);
  formData.append("language_code", languageCode);

  if (Array.isArray(keyterms) && keyterms.length > 0) {
    for (const term of keyterms.slice(0, 50)) {
      const cleaned = term.trim().slice(0, 64);
      if (cleaned) formData.append("keyterms", cleaned);
    }
  }

  const response = await fetchWithRetry(`${SARVAM_API_BASE_URL}/speech-to-text`, {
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
 * Step 2: Rewrite directly into the listener's language and style using sarvam-105b
 * on the current V2 Chat Completions endpoint.
 * Explains office/college jargon, expands short forms from context, preserves names,
 * dates, and feelings, and adds nothing.
 */
export interface RewriteMomentInput {
  text: string;
  targetLanguage: string;
  style: string;
  sourceLanguage?: string | null;
  speakerGender?: string | null;
}

export interface RewriteMomentResult {
  requestId: string | null;
  text: string;
  model: string;
  usedFallback?: boolean;
  fallbackReason?: string | null;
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

  const sourceLabel = sourceLanguage
    ? LANGUAGE_LABELS[sourceLanguage] ?? sourceLanguage
    : "auto-detected";

  const systemPrompt = buildRewriteSystemPrompt(targetLanguage, style);
  const userPrompt = `Source language: ${sourceLabel}\nMessage:\n${trimmed}`;

  const response = await fetchWithRetry(`${SARVAM_API_BASE_URL}/v2/chat/completions`, {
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
    usedFallback: false,
    fallbackReason: null,
  };
}

/**
 * Step 3 (Fallback ONLY): Translate via mayura:v1 on POST /translate.
 * Automatically chunks input to respect mayura:v1's 1,000-character limit.
 */
export interface TranslateFallbackInput {
  text: string;
  targetLanguage: SarvamTtsLanguage;
  sourceLanguage?: string | null;
  style?: string;
  speakerGender?: string | null;
}

export async function translateWithMayura({
  text,
  targetLanguage,
  sourceLanguage,
  style = "warm",
  speakerGender,
}: TranslateFallbackInput): Promise<RewriteMomentResult> {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new SarvamApiError("Text to translate cannot be empty.", 400);
  }
  if (!SUPPORTED_TTS_LANGUAGES.includes(targetLanguage)) {
    throw new SarvamApiError(
      `Unsupported Mayura target language "${targetLanguage}".`,
      400
    );
  }

  const sourceCode = normalizeMayuraSourceLanguage(sourceLanguage);
  const mode = mapStyleToMayuraMode(style);
  const normalizedGender = normalizeSpeakerGender(speakerGender);
  const chunks = splitTextIntoChunks(trimmed, MAX_MAYURA_INPUT_CHARS);

  const translatedChunks: string[] = [];
  let lastRequestId: string | null = null;

  for (const chunk of chunks) {
    const payload: Record<string, unknown> = {
      input: chunk,
      source_language_code: sourceCode,
      target_language_code: targetLanguage,
      model: SARVAM_TRANSLATE_FALLBACK_MODEL,
      mode,
      numerals_format: "international",
    };
    if (normalizedGender) {
      payload.speaker_gender = normalizedGender;
    }

    const response = await fetchWithRetry(`${SARVAM_API_BASE_URL}/translate`, {
      method: "POST",
      headers: createSarvamHeaders(),
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const { message, requestId } = parseErrorBody(await response.text());
      throw friendlySarvamError(response.status, message, requestId);
    }

    const data = (await response.json()) as {
      request_id?: string | null;
      translated_text?: string;
    };

    const translated = data.translated_text?.trim();
    if (!translated) {
      throw new SarvamApiError(
        "Sarvam Mayura returned an empty translation.",
        502,
        data.request_id ?? undefined
      );
    }

    lastRequestId = data.request_id ?? lastRequestId;
    translatedChunks.push(translated);
  }

  return {
    requestId: lastRequestId,
    text: translatedChunks.join(" "),
    model: SARVAM_TRANSLATE_FALLBACK_MODEL,
    usedFallback: true,
    fallbackReason: null,
  };
}

/**
 * Primary rewrite flow: sarvam-105b first, Mayura ONLY as fallback when the LLM fails.
 * Auth/credit/bad-input errors (400/402/403) are not masked by falling back.
 */
export async function rewriteWithFallback(
  input: RewriteMomentInput & { targetLanguage: SarvamTtsLanguage }
): Promise<RewriteMomentResult> {
  try {
    return await rewriteMoment(input);
  } catch (error) {
    // Do not mask missing keys, invalid input, or empty Sarvam credits
    if (
      error instanceof SarvamApiError &&
      (error.status === 400 || error.status === 402 || error.status === 403 || error.status === 500) &&
      error.message.includes("SARVAM_API_KEY")
    ) {
      throw error;
    }
    if (
      error instanceof SarvamApiError &&
      (error.status === 400 || error.status === 402 || error.status === 403)
    ) {
      throw error;
    }

    const reason =
      error instanceof Error ? error.message : "Primary sarvam-105b rewrite failed.";
    console.warn("sarvam-105b failed, falling back to mayura:v1:", reason);

    const fallback = await translateWithMayura({
      text: input.text,
      targetLanguage: input.targetLanguage,
      sourceLanguage: input.sourceLanguage,
      style: input.style,
      speakerGender: input.speakerGender,
    });

    return {
      ...fallback,
      usedFallback: true,
      fallbackReason: reason,
    };
  }
}

/**
 * Step 4: Convert text to speech with bulbul:v4-flash and the listener's pace.
 * Returns base64 audio plus a decoded Buffer ready to store in private Supabase Storage.
 */
export interface SynthesizeSpeechInput {
  text: string;
  languageCode: SarvamTtsLanguage;
  pace?: number;
  speaker?: string | null;
  gender?: string | null;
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
  gender,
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

  const chosenSpeaker = pickDefaultSpeaker(languageCode, speaker, gender);

  const response = await fetchWithRetry(`${SARVAM_API_BASE_URL}/text-to-speech`, {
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

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1)) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

export interface TranslateUiStringsResult {
  strings: Record<string, string>;
  model: string;
  usedFallback: boolean;
}

/**
 * Translates a flat UI string dictionary into one of the 11 supported Sarvam languages.
 * Uses sarvam-105b JSON mode first, falling back to mayura:v1 batched translation if needed.
 * Auth/credit/bad-input errors (400/402/403) and missing SARVAM_API_KEY are surfaced directly.
 */
export async function translateUiStrings({
  strings,
  targetLanguage,
}: {
  strings: Record<string, string>;
  targetLanguage: SarvamTtsLanguage;
}): Promise<TranslateUiStringsResult> {
  if (!SUPPORTED_TTS_LANGUAGES.includes(targetLanguage)) {
    throw new SarvamApiError(
      `Unsupported target language "${targetLanguage}".`,
      400
    );
  }

  // Ensure API key exists before attempting LLM or fallback
  getSarvamApiKey();

  const keys = Object.keys(strings);
  const targetLabel = LANGUAGE_LABELS[targetLanguage] ?? targetLanguage;

  try {
    const response = await fetchWithRetry(`${SARVAM_API_BASE_URL}/v2/chat/completions`, {
      method: "POST",
      headers: createSarvamHeaders(),
      body: JSON.stringify({
        model: SARVAM_LLM_MODEL,
        messages: [
          {
            role: "system",
            content: [
              `You localize mobile app UI labels from English into warm, natural, concise ${targetLabel} (${targetLanguage}).`,
              "Return ONLY a valid JSON object with the exact same keys as the input JSON.",
              "Rules:",
              "1. Keep every JSON key identical and unchanged.",
              "2. Keep placeholders like {n}, {when}, {target}, {name}, {i}, {total}, {lang} intact verbatim.",
              "3. Keep proper names like Google, Chrome, Safari, iPhone, Sarvam, Sarvam AI unchanged.",
              "4. Keep UI button labels short and natural for a mobile screen.",
              "5. Output ONLY raw JSON — no markdown, commentary, or explanations.",
            ].join("\n"),
          },
          {
            role: "user",
            content: JSON.stringify(strings),
          },
        ],
        reasoning_effort: null,
        temperature: 0.2,
        max_tokens: 4096,
      }),
    });

    if (!response.ok) {
      const { message, requestId } = parseErrorBody(await response.text());
      throw friendlySarvamError(response.status, message, requestId);
    }

    const data = (await response.json()) as {
      model?: string;
      choices?: Array<{ message?: { content?: string | null } }>;
    };

    const rawContent = data.choices?.[0]?.message?.content ?? "";
    const parsed = extractJsonObject(rawContent);
    if (!parsed) {
      throw new SarvamApiError("Sarvam returned invalid JSON for UI translation.", 502);
    }

    const result: Record<string, string> = {};
    for (const key of keys) {
      const val = parsed[key];
      result[key] =
        typeof val === "string" && val.trim().length > 0 ? val.trim() : strings[key];
    }

    return {
      strings: result,
      model: data.model ?? SARVAM_LLM_MODEL,
      usedFallback: false,
    };
  } catch (error) {
    if (
      error instanceof SarvamApiError &&
      (error.status === 400 ||
        error.status === 402 ||
        error.status === 403 ||
        error.message.includes("SARVAM_API_KEY"))
    ) {
      throw error;
    }

    const reason =
      error instanceof Error ? error.message : "Primary sarvam-105b UI translation failed.";
    console.warn("sarvam-105b UI translation failed, falling back to mayura:v1:", reason);

    // Fallback: batch lines cleanly under mayura:v1's 1000-char limit
    const result: Record<string, string> = { ...strings };
    const batches: Array<Array<[string, string]>> = [];
    let currentBatch: Array<[string, string]> = [];
    let currentLen = 0;

    for (const key of keys) {
      const val = strings[key].replace(/\n+/g, " ");
      const addLen = val.length + 1;
      if (currentBatch.length > 0 && currentLen + addLen > 850) {
        batches.push(currentBatch);
        currentBatch = [];
        currentLen = 0;
      }
      currentBatch.push([key, val]);
      currentLen += addLen;
    }
    if (currentBatch.length > 0) batches.push(currentBatch);

    for (const batch of batches) {
      const joined = batch.map(([, val]) => val).join("\n");
      const translated = await translateWithMayura({
        text: joined,
        targetLanguage,
        sourceLanguage: "en-IN",
        style: "warm",
      });
      const lines = translated.text.split("\n").map((line) => line.trim());
      if (lines.length === batch.length) {
        batch.forEach(([key, orig], idx) => {
          result[key] = lines[idx] || orig;
        });
      }
    }

    return {
      strings: result,
      model: SARVAM_TRANSLATE_FALLBACK_MODEL,
      usedFallback: true,
    };
  }
}

