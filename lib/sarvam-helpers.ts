/**
 * Pure Sarvam AI constants and helpers (no secrets, safe for Node tests and shared code).
 * All values verified against https://docs.sarvam.ai (Dec 2026) — see docs/sarvam-notes.md.
 */

export const SARVAM_API_BASE_URL = "https://api.sarvam.ai";

export const SARVAM_STT_MODEL = "saaras:v4";
export const SARVAM_STT_MODE = "codemix";
export const SARVAM_LLM_MODEL = "sarvam-105b";
export const SARVAM_TRANSLATE_FALLBACK_MODEL = "mayura:v1";
export const SARVAM_TTS_MODEL = "bulbul:v4-flash";

export const MAX_AUDIO_DURATION_SECONDS = 30;
export const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_REWRITE_INPUT_CHARS = 4000;
export const MAX_MAYURA_INPUT_CHARS = 1000; // mayura:v1 limit per request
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
 * Verified bulbul:v4-flash persona speaker IDs copied verbatim from Sarvam's
 * Voices and Best Practices docs (Dec 2026). Do not add unverified names.
 * Note: bn-IN and kn-IN fall back to shubh_enhi_companion until a native voice
 * is selected from the Sarvam Voices catalog.
 */
export const DEFAULT_TTS_SPEAKER = "shubh_enhi_companion";

export const VERIFIED_SPEAKERS_BY_LANGUAGE: Partial<
  Record<SarvamTtsLanguage, { default: string; male?: string; female?: string }>
> = {
  "en-IN": {
    default: "sanchita_en_companion",
    female: "sanchita_en_companion",
    male: "dev_en_conversational",
  },
  "hi-IN": {
    default: "roopa_hi_companion",
    female: "roopa_hi_companion",
    male: "shubh_hi_customer",
  },
  "gu-IN": {
    default: "pooja_gu_conversational",
    female: "pooja_gu_conversational",
  },
  "ml-IN": {
    default: "sreejith_ml_customer",
    male: "sreejith_ml_customer",
  },
  "mr-IN": {
    default: "neha_mr_narration",
    female: "neha_mr_narration",
    male: "soham_mr_narration",
  },
  "od-IN": {
    // Odia speaker IDs use the "or" tag, while language_code is "od-IN".
    default: "ipsita_or_customer",
    female: "ipsita_or_customer",
  },
  "pa-IN": {
    default: "anand_pa_customer",
    male: "anand_pa_customer",
  },
  "ta-IN": {
    default: "gokul_ta_narration",
    male: "gokul_ta_narration",
  },
  "te-IN": {
    default: "kavitha_te_conversation",
    female: "kavitha_te_conversation",
  },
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
  if (custom) return custom;

  const entry = VERIFIED_SPEAKERS_BY_LANGUAGE[languageCode];
  if (!entry) return DEFAULT_TTS_SPEAKER;

  const normalizedGender = normalizeSpeakerGender(gender);
  if (normalizedGender === "Male" && entry.male) return entry.male;
  if (normalizedGender === "Female" && entry.female) return entry.female;
  return entry.default;
}

export function mapStyleToMayuraMode(style: string): MayuraMode {
  const normalized = style.trim().toLowerCase();
  if (normalized.includes("respect") || normalized.includes("formal")) {
    return "formal";
  }
  if (normalized.includes("casual") || normalized.includes("hinglish") || normalized.includes("code")) {
    return "code-mixed";
  }
  if (normalized.includes("classic")) {
    return "classic-colloquial";
  }
  return "modern-colloquial";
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
