import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/server";
import {
  EN_STRINGS,
  HI_STRINGS,
  isBuiltInUiLang,
  normalizeUiLang,
  type UiLang,
} from "@/lib/i18n";
import {
  SUPPORTED_TTS_LANGUAGES,
  SarvamApiError,
  translateUiStrings,
} from "@/lib/sarvam";

const ALLOWED_TARGETS = new Set<string>(SUPPORTED_TTS_LANGUAGES);

interface CachedTranslationPack {
  strings: Record<string, string>;
  model: string;
  usedFallback: boolean;
  cachedAt: number;
}

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const serverPackCache = new Map<UiLang, CachedTranslationPack>();

export async function POST(request: Request) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  let rawTarget = "";
  try {
    const body = (await request.json()) as { target_language?: unknown };
    rawTarget = typeof body?.target_language === "string" ? body.target_language.trim() : "";
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const normalized = normalizeUiLang(rawTarget);
  if (!rawTarget || !ALLOWED_TARGETS.has(normalized)) {
    return NextResponse.json(
      {
        error: `Unsupported target_language. Choose one of: ${SUPPORTED_TTS_LANGUAGES.join(", ")}.`,
      },
      { status: 400 }
    );
  }

  // Instant built-in packs for English and Hindi
  if (isBuiltInUiLang(normalized)) {
    return NextResponse.json({
      language: normalized,
      strings: normalized === "hi-IN" ? HI_STRINGS : EN_STRINGS,
      model: "builtin",
      used_fallback: false,
      cached: true,
    });
  }

  const existing = serverPackCache.get(normalized);
  if (existing && Date.now() - existing.cachedAt < CACHE_TTL_MS) {
    return NextResponse.json({
      language: normalized,
      strings: existing.strings,
      model: existing.model,
      used_fallback: existing.usedFallback,
      cached: true,
    });
  }

  try {
    const translated = await translateUiStrings({
      strings: EN_STRINGS,
      targetLanguage: normalized,
    });

    serverPackCache.set(normalized, {
      strings: translated.strings,
      model: translated.model,
      usedFallback: translated.usedFallback,
      cachedAt: Date.now(),
    });

    return NextResponse.json({
      language: normalized,
      strings: translated.strings,
      model: translated.model,
      used_fallback: translated.usedFallback,
      cached: false,
    });
  } catch (error) {
    if (error instanceof SarvamApiError) {
      return NextResponse.json(
        { error: error.message, request_id: error.requestId ?? null },
        { status: error.status }
      );
    }
    console.error("POST /api/i18n/translate error:", error);
    return NextResponse.json(
      { error: "Could not translate app labels right now." },
      { status: 500 }
    );
  }
}
