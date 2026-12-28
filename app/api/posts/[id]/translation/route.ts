import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/server";
import { getJoinedCircle, isPostReleased } from "@/lib/circles-server";
import {
  SUPPORTED_TTS_LANGUAGES,
  isAllowedPipelineLanguage,
  mapStyleToMayuraMode,
} from "@/lib/sarvam";
import { createAdminClient } from "@/lib/supabase/admin";
import { isValidUuid } from "@/lib/validation";
import { runVoiceTranslationPipeline } from "@/lib/voice-pipeline";

async function getOrCreateTranslation(
  postId: string,
  overrides: { language?: unknown; style?: unknown; speech_pace?: unknown }
) {
  const auth = await requireApiProfile();
  if (!auth.ok) return auth.response;

  if (!isValidUuid(postId)) {
    return NextResponse.json({ error: "Invalid post id." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: post } = await admin
    .from("posts")
    .select("*")
    .eq("id", postId)
    .maybeSingle();

  if (!post) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }

  const isSender = post.sender_id === auth.profile.id;
  if (!isSender) {
    const joined = await getJoinedCircle(post.circle_id as string, auth.profile.id);
    if (!joined) {
      return NextResponse.json(
        { error: "You must be a joined member of this circle." },
        { status: 403 }
      );
    }
    if (post.status !== "shared" || !isPostReleased(post.release_at as string | null)) {
      return NextResponse.json(
        { error: "This message is not available yet." },
        { status: 403 }
      );
    }
  }

  const languageRaw =
    typeof overrides.language === "string" && overrides.language.trim()
      ? overrides.language.trim()
      : auth.profile.language || "en-IN";

  if (!isAllowedPipelineLanguage(languageRaw)) {
    return NextResponse.json(
      {
        error: `Unsupported language "${languageRaw}". Supported: ${SUPPORTED_TTS_LANGUAGES.join(", ")}.`,
      },
      { status: 400 }
    );
  }

  const rawStyleInput =
    typeof overrides.style === "string" && overrides.style.trim()
      ? overrides.style.trim()
      : auth.profile.style || "warm";
  const styleRaw = mapStyleToMayuraMode(rawStyleInput);

  const paceInput =
    overrides.speech_pace !== undefined &&
    overrides.speech_pace !== null &&
    overrides.speech_pace !== ""
      ? Number(overrides.speech_pace)
      : Number(auth.profile.speech_pace ?? 1.0);

  if (!Number.isFinite(paceInput) || paceInput < 0.5 || paceInput > 2.0) {
    return NextResponse.json(
      { error: "speech_pace must be a number between 0.5 and 2.0." },
      { status: 400 }
    );
  }

  const result = await runVoiceTranslationPipeline({
    postId,
    targetLanguage: languageRaw,
    pace: Number(paceInput.toFixed(2)),
    styleOverride: styleRaw,
  });

  return NextResponse.json({
    translation: {
      post_id: postId,
      language: result.targetLanguage,
      style: styleRaw,
      speech_pace: Number(paceInput.toFixed(2)),
      text: result.translatedText ?? result.transcript ?? "",
      audio_path: result.audioPath,
      audio_url: result.audioUrl,
      use_original: result.useOriginal,
      translation_unavailable: result.translationUnavailable,
    },
    cached: result.cached,
    use_original: result.useOriginal,
    translation_unavailable: result.translationUnavailable,
    detected_language: result.detectedLanguage,
    model: result.model,
    speaker: result.speaker,
    failed_step: result.failedStep ?? null,
    warning: result.warning ?? null,
  });
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  return getOrCreateTranslation(id, {
    language: searchParams.get("language") ?? undefined,
    style: searchParams.get("style") ?? undefined,
    speech_pace: searchParams.get("speech_pace") ?? undefined,
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  let body: Record<string, unknown> = {};
  try {
    const raw = await request.text();
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        body = parsed as Record<string, unknown>;
      }
    }
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  return getOrCreateTranslation(id, {
    language: body.language,
    style: body.style,
    speech_pace: body.speech_pace,
  });
}
