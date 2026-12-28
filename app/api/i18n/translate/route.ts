import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/server";
import {
  EN_STRINGS,
  HI_STRINGS,
  isBuiltInUiLang,
  parseStrictUiLang,
  type UiLang,
} from "@/lib/i18n";
import {
  SUPPORTED_TTS_LANGUAGES,
  SarvamApiError,
  translateUiStrings,
} from "@/lib/sarvam";

interface CachedTranslationPack {
  strings: Record<string, string>;
  model: string;
  usedFallback: boolean;
  translatedCount: number;
  totalCount: number;
  cachedAt: number;
}

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const serverPackCache = new Map<UiLang, CachedTranslationPack>();

export async function POST(request: Request) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  let rawTarget = "";
  let forceRefresh = false;
  try {
    const body = (await request.json()) as {
      target_language?: unknown;
      force_refresh?: unknown;
    };
    rawTarget = typeof body?.target_language === "string" ? body.target_language.trim() : "";
    forceRefresh = body?.force_refresh === true;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsedTarget = parseStrictUiLang(rawTarget);
  if (!parsedTarget) {
    return NextResponse.json(
      {
        error: `Unsupported target_language "${rawTarget}". Choose one of: ${SUPPORTED_TTS_LANGUAGES.join(", ")}.`,
      },
      { status: 400 }
    );
  }

  // Instant built-in packs for English and Hindi
  if (isBuiltInUiLang(parsedTarget)) {
    const builtin = parsedTarget === "hi-IN" ? HI_STRINGS : EN_STRINGS;
    return NextResponse.json({
      language: parsedTarget,
      strings: builtin,
      model: "builtin",
      used_fallback: false,
      partial: false,
      cached: true,
    });
  }

  if (!forceRefresh) {
    const existing = serverPackCache.get(parsedTarget);
    if (existing && Date.now() - existing.cachedAt < CACHE_TTL_MS) {
      return NextResponse.json({
        language: parsedTarget,
        strings: existing.strings,
        model: existing.model,
        used_fallback: existing.usedFallback,
        translated_count: existing.translatedCount,
        total_count: existing.totalCount,
        partial: false,
        cached: true,
      });
    }
  }

  try {
    const translated = await translateUiStrings({
      strings: EN_STRINGS,
      targetLanguage: parsedTarget,
    });

    const isComplete =
      translated.totalCount > 0 &&
      translated.translatedCount >= Math.floor(translated.totalCount * 0.5);

    if (isComplete) {
      serverPackCache.set(parsedTarget, {
        strings: translated.strings,
        model: translated.model,
        usedFallback: translated.usedFallback,
        translatedCount: translated.translatedCount,
        totalCount: translated.totalCount,
        cachedAt: Date.now(),
      });
    } else {
      serverPackCache.delete(parsedTarget);
    }

    return NextResponse.json({
      language: parsedTarget,
      strings: translated.strings,
      model: translated.model,
      used_fallback: translated.usedFallback,
      translated_count: translated.translatedCount,
      total_count: translated.totalCount,
      partial: !isComplete,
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
