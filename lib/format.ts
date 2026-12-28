export const LANGUAGE_NAME_MAP: Record<string, { en: string; hi: string }> = {
  "en-IN": { en: "English", hi: "अंग्रेज़ी" },
  "hi-IN": { en: "Hindi", hi: "हिंदी" },
  "bn-IN": { en: "Bengali", hi: "बंगाली" },
  "gu-IN": { en: "Gujarati", hi: "गुजराती" },
  "kn-IN": { en: "Kannada", hi: "कन्नड़" },
  "ml-IN": { en: "Malayalam", hi: "मलयालम" },
  "mr-IN": { en: "Marathi", hi: "मराठी" },
  "od-IN": { en: "Odia", hi: "ओड़िया" },
  "pa-IN": { en: "Punjabi", hi: "पंजाबी" },
  "ta-IN": { en: "Tamil", hi: "तमिल" },
  "te-IN": { en: "Telugu", hi: "तेलुगु" },
};

export function languageLabel(code: string | null | undefined, uiLang: "en" | "hi" = "en"): string {
  if (!code) return uiLang === "hi" ? "अंग्रेज़ी" : "English";
  return LANGUAGE_NAME_MAP[code]?.[uiLang] ?? code;
}

export function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function formatRecapShort(
  recapDay: string,
  recapTime: string
): string {
  const dayCap = recapDay ? recapDay.charAt(0).toUpperCase() + recapDay.slice(1) : "Sunday";
  const [hhRaw = "18", mmRaw = "00"] = (recapTime || "18:00:00").split(":");
  const hh = Number(hhRaw);
  const period = hh >= 12 ? "pm" : "am";
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  const mins = Number(mmRaw) > 0 ? `:${mmRaw}` : "";
  return `${dayCap}, ${h12}${mins} ${period}`;
}

export function sanitizeTelHref(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const cleaned = phone.replace(/[^\d+]/g, "");
  return cleaned.length >= 6 ? `tel:${cleaned}` : null;
}

const AVATAR_COLORS = [
  "bg-[#FE9E91] text-[#231519]",
  "bg-[#FDB022] text-[#231519]",
  "bg-[#CFE0A6] text-[#231519]",
  "bg-[#F7C2D2] text-[#231519]",
  "bg-[#C9DDF2] text-[#231519]",
  "bg-[#FEFACA] text-[#231519]",
];

const PARCHI_HEX_COLORS = [
  "#FE9E91",
  "#FDB022",
  "#CFE0A6",
  "#F7C2D2",
  "#C9DDF2",
  "#FEFACA",
];

export function avatarColorClass(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % AVATAR_COLORS.length;
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

export function parchiHexColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % PARCHI_HEX_COLORS.length;
  }
  return PARCHI_HEX_COLORS[Math.abs(hash) % PARCHI_HEX_COLORS.length];
}

export function deriveShortTeaserTitle(
  text: string | null | undefined,
  kind: "voice" | "text" = "text",
  hasPhoto = false
): string {
  if (text && text.trim()) {
    const words = text.trim().replace(/["""'']/g, "").split(/\s+/).slice(0, 3);
    const short = words.join(" ");
    return short.length > 22 ? `${short.slice(0, 21).trim()}…` : short;
  }
  if (hasPhoto) return "New photo";
  if (kind === "voice") return "Voice note";
  return "New parchi";
}

export function splitIntoSentences(text: string): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  const parts = cleaned
    .split(/(?<=[.!?।])\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [cleaned];
}

export function relativeShortDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 2) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return "today";
  const days = Math.floor(hrs / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  return "last week";
}
