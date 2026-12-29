/**
 * Pure Sarvam AI constants and helpers (no secrets, safe for Node tests and shared code).
 * All values verified against https://docs.sarvam.ai (Dec 2026) — see docs/sarvam-notes.md.
 */

export const SARVAM_API_BASE_URL = "https://api.sarvam.ai";

export const SARVAM_STT_MODEL = "saaras:v4";
export const SARVAM_STT_MODE = "transcribe";
export const SARVAM_LLM_MODEL = "sarvam-105b";
export const SARVAM_TRANSLATE_FALLBACK_MODEL = "mayura:v1";
export const SARVAM_TRANSLATE_EXTENDED_MODEL = "sarvam-translate:v1";
export const SARVAM_TTS_MODEL = "bulbul:v4-flash";

export const MAX_AUDIO_DURATION_SECONDS = 30;
export const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_REWRITE_INPUT_CHARS = 4000;
export const MAX_MAYURA_INPUT_CHARS = 1000; // mayura:v1 limit per request
export const MAX_SARVAM_TRANSLATE_INPUT_CHARS = 2000; // sarvam-translate:v1 limit per request
export const MAX_TTS_TEXT_CHARS = 2500; // REST /text-to-speech limit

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

/**
 * The 11-language set shared by bulbul:v4-flash and mayura:v1.
 */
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

export type MayuraMode =
  | "formal"
  | "classic-colloquial"
  | "modern-colloquial"
  | "code-mixed";

export type SarvamSpeakerGender = "Male" | "Female";

/**
 * Allowed 11-language set for Pitaara's voice translation pipeline.
 */
export function isAllowedPipelineLanguage(
  code: string | null | undefined
): code is SarvamTtsLanguage {
  if (!code) return false;
  return (SUPPORTED_TTS_LANGUAGES as readonly string[]).includes(code.trim());
}

/**
 * Default bulbul:v4-flash persona IDs (REQUIRED by Sarvam: v3 short names like "shubh"
 * return HTTP 400 when sent with model="bulbul:v4-flash").
 * - Male / default: "shubh_enhi_ads"
 * - Female: "ishita_en_social"
 */
export const DEFAULT_TTS_SPEAKER = "shubh_enhi_ads";
export const DEFAULT_FEMALE_TTS_SPEAKER = "ishita_en_social";

export const VERIFIED_BULBUL_V4_SPEAKERS = new Set([
  "shubh_enhi_ads",
  "ishita_en_social",
  "ishita_hi_ads",
  "ishita_hi_devotional",
  "ritu_hi_customer",
  "simran_en_customer",
  "shubh_hi_devotional",
]);

export const VERIFIED_BULBUL_V3_SPEAKERS = VERIFIED_BULBUL_V4_SPEAKERS;

export const VERIFIED_SPEAKERS_BY_LANGUAGE: Partial<
  Record<SarvamTtsLanguage, { default: string; male?: string; female?: string }>
> = {
  "en-IN": { default: "shubh_enhi_ads", male: "shubh_enhi_ads", female: "ishita_en_social" },
  "hi-IN": { default: "shubh_enhi_ads", male: "shubh_enhi_ads", female: "ishita_en_social" },
  "bn-IN": { default: "shubh_enhi_ads", male: "shubh_enhi_ads", female: "ishita_en_social" },
  "gu-IN": { default: "shubh_enhi_ads", male: "shubh_enhi_ads", female: "ishita_en_social" },
  "kn-IN": { default: "shubh_enhi_ads", male: "shubh_enhi_ads", female: "ishita_en_social" },
  "ml-IN": { default: "shubh_enhi_ads", male: "shubh_enhi_ads", female: "ishita_en_social" },
  "mr-IN": { default: "shubh_enhi_ads", male: "shubh_enhi_ads", female: "ishita_en_social" },
  "od-IN": { default: "shubh_enhi_ads", male: "shubh_enhi_ads", female: "ishita_en_social" },
  "pa-IN": { default: "shubh_enhi_ads", male: "shubh_enhi_ads", female: "ishita_en_social" },
  "ta-IN": { default: "shubh_enhi_ads", male: "shubh_enhi_ads", female: "ishita_en_social" },
  "te-IN": { default: "shubh_enhi_ads", male: "shubh_enhi_ads", female: "ishita_en_social" },
};

export function normalizeSpeakerGender(
  raw: string | null | undefined
): SarvamSpeakerGender | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().toLowerCase();
  if (["male", "man", "boy", "m"].includes(cleaned)) return "Male";
  if (["female", "woman", "girl", "f"].includes(cleaned)) return "Female";
  return undefined;
}

export function pickDefaultSpeaker(
  languageCode: SarvamTtsLanguage,
  preferredVoiceId?: string | null,
  gender?: string | null
): string {
  const custom = preferredVoiceId?.trim().toLowerCase();
  if (custom && VERIFIED_BULBUL_V4_SPEAKERS.has(custom)) return custom;

  const entry = VERIFIED_SPEAKERS_BY_LANGUAGE[languageCode];
  if (!entry) return DEFAULT_TTS_SPEAKER;

  const normalizedGender = normalizeSpeakerGender(gender);
  if (normalizedGender === "Male" && entry.male) return entry.male;
  if (normalizedGender === "Female" && entry.female) return entry.female;
  return entry.default || DEFAULT_TTS_SPEAKER;
}

export function mapStyleToMayuraMode(style: string): MayuraMode {
  const normalized = style.trim().toLowerCase();
  if (normalized.includes("respect") || normalized.includes("formal")) {
    return "formal";
  }
  if (normalized.includes("casual") || normalized.includes("hinglish") || normalized.includes("code")) {
    return "code-mixed";
  }
  if (normalized.includes("modern")) {
    return "modern-colloquial";
  }
  return "classic-colloquial";
}

export function normalizeMayuraSourceLanguage(
  sourceLanguage: string | null | undefined
): SarvamTtsLanguage | "auto" {
  if (!sourceLanguage) return "auto";
  const trimmed = sourceLanguage.trim();
  if ((SUPPORTED_TTS_LANGUAGES as readonly string[]).includes(trimmed)) {
    return trimmed as SarvamTtsLanguage;
  }
  return "auto";
}

/**
 * Splits text on sentence boundaries into chunks that each fit within maxChars
 * (used for mayura:v1's 1,000-character per-request limit).
 */
export function splitTextIntoChunks(text: string, maxChars = MAX_MAYURA_INPUT_CHARS): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxChars) return [trimmed];

  const sentences = trimmed
    .split(/(?<=[.!?।॥\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = "";

  const pushOversized = (piece: string) => {
    let remaining = piece;
    while (remaining.length > maxChars) {
      let splitAt = remaining.lastIndexOf(" ", maxChars);
      if (splitAt <= 0) splitAt = maxChars;
      chunks.push(remaining.slice(0, splitAt).trim());
      remaining = remaining.slice(splitAt).trim();
    }
    if (remaining) current = remaining;
  };

  for (const sentence of sentences) {
    if (!current) {
      if (sentence.length <= maxChars) {
        current = sentence;
      } else {
        pushOversized(sentence);
      }
      continue;
    }

    if (current.length + 1 + sentence.length <= maxChars) {
      current = `${current} ${sentence}`;
    } else {
      chunks.push(current);
      current = "";
      if (sentence.length <= maxChars) {
        current = sentence;
      } else {
        pushOversized(sentence);
      }
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

export function buildRewriteSystemPrompt(
  targetLanguage: string,
  style: string
): string {
  const targetLabel = LANGUAGE_LABELS[targetLanguage] ?? targetLanguage;
  return [
    `You rewrite short family and friend messages straight into ${targetLabel} (${targetLanguage}) in a "${style}" style.`,
    "Rules:",
    "1. Write directly in the listener's language and style. Output ONLY the rewritten message — no intro, notes, labels, or quotation marks.",
    "2. Explain office, tech, or college jargon briefly and naturally in everyday words.",
    "3. Expand short forms, acronyms, or texting abbreviations using context (for example: 'tmrw' -> tomorrow, 'prof' -> professor, 'WFH' -> working from home).",
    "4. Keep all names, dates, times, numbers, facts, and feelings faithful to the original.",
    "5. Add NOTHING that is not in the original message.",
    "6. Write Indic words in their native script and English words in Latin script so text-to-speech reads it naturally.",
  ].join("\n");
}

export function buildJargonSimplifySystemPrompt(
  targetLanguage: string,
  style: string
): string {
  const targetLabel = LANGUAGE_LABELS[targetLanguage] ?? targetLanguage;
  return [
    `The message below is already translated into ${targetLabel} (${targetLanguage}) in a "${style}" style.`,
    "Check whether it contains any office, tech, or college jargon, acronyms, or confusing short forms (for example: PM, sprint, deployment, blocked, build, assessment centre, WFH, tmrw, prof).",
    "Rules:",
    `1. If it HAS jargon or confusing abbreviations, completely replace those words with brief, natural everyday ${targetLabel} words a grandparent or family member easily understands. Do NOT keep the original jargon word or put it in parentheses.`,
    "2. If it is ALREADY simple and clear with no jargon, return the message EXACTLY as given (unchanged).",
    "3. Preserve all names, dates, times, numbers, facts, tone, and feelings.",
    "4. Output ONLY the final message — no explanations, labels, notes, or quotation marks.",
    "5. Write Indic words in their native script and English words in Latin script so text-to-speech reads it naturally.",
  ].join("\n");
}
