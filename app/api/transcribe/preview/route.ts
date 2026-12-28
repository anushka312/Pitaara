import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/server";
import {
  MAX_REWRITE_INPUT_CHARS,
  SUPPORTED_TTS_LANGUAGES,
  SarvamApiError,
  type SarvamTtsLanguage,
  rewriteWithFallback,
} from "@/lib/sarvam";

const ALLOWED_LANGUAGES = new Set<string>(SUPPORTED_TTS_LANGUAGES);

/**
 * POST /api/transcribe/preview
 * Generates a read-only Sarvam rewrite/translation preview ("How [Name] will read it")
 * on the Check your moment screen before sending. Never writes to the database.
 */
export async function POST(request: Request) {
  const auth = await requireApiProfile();
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Expected a JSON object." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text) {
    return NextResponse.json({ error: "Text cannot be empty." }, { status: 400 });
  }
  if (text.length > MAX_REWRITE_INPUT_CHARS) {
    return NextResponse.json(
      { error: `Text is too long to preview (max ${MAX_REWRITE_INPUT_CHARS} characters).` },
      { status: 400 }
    );
  }

  const targetLanguage =
    typeof body.target_language === "string" && body.target_language.trim()
      ? body.target_language.trim()
      : auth.profile.language || "en-IN";
  if (!ALLOWED_LANGUAGES.has(targetLanguage)) {
    return NextResponse.json(
      { error: `Unsupported target language "${targetLanguage}".` },
      { status: 400 }
    );
  }

  const style =
    typeof body.style === "string" && body.style.trim()
      ? body.style.trim()
      : "simple";
  const sourceLanguage =
    typeof body.source_language === "string" && body.source_language.trim()
      ? body.source_language.trim()
      : null;
  const speakerGender =
    typeof body.speaker_gender === "string" && body.speaker_gender.trim()
      ? body.speaker_gender.trim()
      : null;

  try {
    const result = await rewriteWithFallback({
      text,
      targetLanguage: targetLanguage as SarvamTtsLanguage,
      style,
      sourceLanguage,
      speakerGender,
    });

    return NextResponse.json({
      text: result.text,
      model: result.model,
      used_fallback: result.usedFallback,
      target_language: targetLanguage,
      style,
    });
  } catch (err) {
    if (err instanceof SarvamApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/transcribe/preview error:", err);
    return NextResponse.json(
      { error: "Could not preview the translation right now." },
      { status: 500 }
    );
  }
}
