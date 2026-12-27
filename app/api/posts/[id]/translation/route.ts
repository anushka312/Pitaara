import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/server";
import { getJoinedCircle, isPostReleased } from "@/lib/circles-server";
import {
  SUPPORTED_TTS_LANGUAGES,
  SarvamApiError,
  type SarvamTtsLanguage,
  rewriteWithFallback,
  synthesizeSpeech,
} from "@/lib/sarvam";
import { createSignedMediaUrl, uploadPrivateFile } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";
import { isValidUuid } from "@/lib/validation";

const ALLOWED_LANGUAGES = new Set<string>(SUPPORTED_TTS_LANGUAGES);

function sanitizeKeySegment(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9_-]/g, "_").slice(0, 32);
}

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

  if (!ALLOWED_LANGUAGES.has(languageRaw)) {
    return NextResponse.json(
      {
        error: `Unsupported language "${languageRaw}". Supported: ${SUPPORTED_TTS_LANGUAGES.join(", ")}.`,
      },
      { status: 400 }
    );
  }
  const language = languageRaw as SarvamTtsLanguage;

  const styleRaw =
    typeof overrides.style === "string" && overrides.style.trim()
      ? overrides.style.trim().toLowerCase()
      : (auth.profile.style || "warm").toLowerCase();

  if (styleRaw.length > 40) {
    return NextResponse.json(
      { error: "Style must be 40 characters or fewer." },
      { status: 400 }
    );
  }
  const style = styleRaw;

  const paceInput =
    overrides.speech_pace !== undefined && overrides.speech_pace !== null && overrides.speech_pace !== ""
      ? Number(overrides.speech_pace)
      : Number(auth.profile.speech_pace ?? 1.0);

  if (!Number.isFinite(paceInput) || paceInput < 0.5 || paceInput > 2.0) {
    return NextResponse.json(
      { error: "speech_pace must be a number between 0.5 and 2.0." },
      { status: 400 }
    );
  }
  const speechPace = Number(paceInput.toFixed(2));

  // 1. Check saved cache first (unique per post_id, language, style, speech_pace)
  const { data: existing } = await admin
    .from("translations")
    .select("*")
    .eq("post_id", postId)
    .eq("language", language)
    .eq("style", style)
    .eq("speech_pace", speechPace)
    .maybeSingle();

  if (existing && existing.text) {
    // If text was saved earlier but audio upload failed, retry only TTS now.
    let audioPath = (existing.audio_path as string | null) ?? null;
    let audioWarning: string | null = null;

    if (!audioPath) {
      try {
        const speech = await synthesizeSpeech({
          text: (existing.text as string).slice(0, 2500),
          languageCode: language,
          pace: speechPace,
          speaker: auth.profile.voice_id,
          gender: auth.profile.gender,
          outputCodec: "mp3",
          sampleRate: 24000,
        });
        const storagePath = `translations/${postId}/${sanitizeKeySegment(language)}_${sanitizeKeySegment(style)}_${speechPace.toFixed(2)}.mp3`;
        const uploaded = await uploadPrivateFile({
          path: storagePath,
          buffer: speech.audioBuffer,
          contentType: speech.contentType,
        });
        if (!uploaded.error && uploaded.path) {
          audioPath = uploaded.path;
          await admin
            .from("translations")
            .update({ audio_path: audioPath })
            .eq("id", existing.id as string);
        } else {
          audioWarning =
            "Translation text reused, but audio upload failed. Check the private 'pitaara-media' bucket.";
        }
      } catch (err) {
        audioWarning =
          err instanceof SarvamApiError
            ? err.message
            : "Could not synthesize audio right now.";
      }
    }

    const audioUrl = await createSignedMediaUrl(audioPath);
    return NextResponse.json({
      translation: {
        ...existing,
        audio_path: audioPath,
        audio_url: audioUrl,
      },
      cached: true,
      warning: audioWarning,
    });
  }

  // 2. First time opened — rewrite with sarvam-105b (mayura:v1 fallback) + bulbul:v4-flash TTS
  const sourceText =
    typeof post.original_text === "string" ? post.original_text.trim() : "";
  if (!sourceText) {
    return NextResponse.json(
      { error: "This post has no text or transcript yet to translate." },
      { status: 400 }
    );
  }

  try {
    // Look up sender gender to improve grammatical gender if Mayura fallback runs.
    const { data: senderRow } = await admin
      .from("users")
      .select("gender")
      .eq("id", post.sender_id as string)
      .maybeSingle();

    const rewritten = await rewriteWithFallback({
      text: sourceText,
      targetLanguage: language,
      style,
      sourceLanguage: (post.original_language as string | null) ?? null,
      speakerGender: (senderRow?.gender as string | null) ?? null,
    });

    let audioPath: string | null = null;
    let audioWarning: string | null = null;

    const speechText = rewritten.text.slice(0, 2500);
    const speech = await synthesizeSpeech({
      text: speechText,
      languageCode: language,
      pace: speechPace,
      speaker: auth.profile.voice_id,
      gender: auth.profile.gender,
      outputCodec: "mp3",
      sampleRate: 24000,
    });

    const storagePath = `translations/${postId}/${sanitizeKeySegment(language)}_${sanitizeKeySegment(style)}_${speechPace.toFixed(2)}.mp3`;
    const uploaded = await uploadPrivateFile({
      path: storagePath,
      buffer: speech.audioBuffer,
      contentType: speech.contentType,
    });

    if (uploaded.error) {
      audioWarning =
        "Translation text saved, but audio upload failed. Create the private 'pitaara-media' bucket in Supabase Storage.";
    } else {
      audioPath = uploaded.path;
    }

    const { data: saved, error: saveError } = await admin
      .from("translations")
      .upsert(
        {
          post_id: postId,
          language,
          style,
          speech_pace: speechPace,
          text: rewritten.text,
          audio_path: audioPath,
        },
        { onConflict: "post_id,language,style,speech_pace" }
      )
      .select("*")
      .single();

    if (saveError) {
      console.error("Save translation error:", saveError.message);
      return NextResponse.json(
        { error: "Could not save the translation right now." },
        { status: 500 }
      );
    }

    const audioUrl = await createSignedMediaUrl(saved.audio_path as string | null);

    return NextResponse.json(
      {
        translation: {
          ...saved,
          audio_url: audioUrl,
        },
        cached: false,
        model: rewritten.model,
        used_fallback: Boolean(rewritten.usedFallback),
        speaker: speech.speaker,
        warning: audioWarning,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof SarvamApiError) {
      return NextResponse.json(
        { error: error.message, request_id: error.requestId ?? null },
        { status: error.status }
      );
    }
    console.error("Translation generation error:", error);
    return NextResponse.json(
      { error: "Something went wrong while creating the translation." },
      { status: 500 }
    );
  }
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
