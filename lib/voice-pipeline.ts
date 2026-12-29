import "server-only";
import {
  MAX_TTS_TEXT_CHARS,
  SarvamApiError,
  type SarvamTtsLanguage,
  isAllowedPipelineLanguage,
  mapStyleToMayuraMode,
  pickDefaultSpeaker,
  simplifyJargon,
  synthesizeSpeech,
  transcribeAudio,
  translateTextForPipeline,
} from "@/lib/sarvam";
import {
  createSignedMediaUrl,
  downloadPrivateFile,
  uploadPrivateFile,
} from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";

export interface VoicePipelineResult {
  status: "ready" | "unavailable";
  useOriginal: boolean;
  cached: boolean;
  targetLanguage: string;
  detectedLanguage: string | null;
  transcript: string | null;
  translatedText: string | null;
  audioPath: string | null;
  audioUrl: string | null;
  model: string | null;
  speaker: string | null;
  translationUnavailable: boolean;
  failedStep?: "stt" | "translate" | "tts" | "storage" | null;
  warning?: string | null;
}

function sanitizeKeySegment(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9_-]/g, "_").slice(0, 32);
}

/**
 * Safely persists a row in public.translations including speaker and sender_gender.
 * Falls back gracefully if the database hasn't added those columns yet.
 */
async function upsertTranslationRow(
  admin: ReturnType<typeof createAdminClient>,
  row: {
    post_id: string;
    language: string;
    style: string;
    speech_pace: number;
    speaker: string;
    sender_gender: string | null;
    text: string;
    audio_path: string | null;
  }
): Promise<void> {
  const { error } = await admin
    .from("translations")
    .upsert(row, { onConflict: "post_id,language,style,speech_pace" });

  if (error) {
    if (error.message.includes("speaker") || error.message.includes("sender_gender")) {
      const { error: fallbackError } = await admin.from("translations").upsert(
        {
          post_id: row.post_id,
          language: row.language,
          style: row.style,
          speech_pace: row.speech_pace,
          text: row.text,
          audio_path: row.audio_path,
        },
        { onConflict: "post_id,language,style,speech_pace" }
      );
      if (fallbackError) {
        console.warn(`[voice-pipeline] translation upsert fallback error:`, fallbackError.message);
      }
      return;
    }
    console.warn(`[voice-pipeline] translation upsert error:`, error.message);
  }
}

/**
 * Safely updates translation_status / translation_error on public.posts.
 * If the database hasn't been migrated with those columns yet, logs a hint
 * without crashing the request or losing the message.
 */
export async function updatePostTranslationState(
  admin: ReturnType<typeof createAdminClient>,
  postId: string,
  state: {
    translation_status: "none" | "processing" | "ready" | "unavailable";
    translation_error?: string | null;
    original_text?: string | null;
    original_language?: string | null;
  }
): Promise<void> {
  const { error } = await admin.from("posts").update(state).eq("id", postId);
  if (error) {
    if (error.message.includes("translation_status") || error.message.includes("translation_error")) {
      // Fall back to updating only original_text / original_language on older schemas.
      const fallback: Record<string, unknown> = {};
      if ("original_text" in state) fallback.original_text = state.original_text;
      if ("original_language" in state) fallback.original_language = state.original_language;
      if (Object.keys(fallback).length > 0) {
        await admin.from("posts").update(fallback).eq("id", postId);
      }
      return;
    }
    console.warn(`[voice-pipeline] could not update post ${postId} state:`, error.message);
  }
}

/**
 * Server-side voice message translation pipeline:
 * 1. STT (saaras:v4, mode: transcribe, language_code: unknown) if transcript/language missing.
 * 2. Empty transcript or unknown language -> deliver original audio.
 * 3. Receiver preferred language matches detected language -> deliver original audio and stop.
 * 4. Check cache by (post_id, language).
 * 5. Translate (mayura:v1 modern-colloquial <=1000 chars; sarvam-translate:v1 formal-only <=2000 chars
 *    when sender speaks a language outside the 11 allowed languages).
 * 6. TTS (bulbul:v3, speaker "shubh", language_code = receiver language, <=2500 chars), decode base64,
 *    store playable MP3 in private Supabase Storage.
 * 7. Mark post "ready". On any failure, log step + error body and deliver original audio with
 *    "translation unavailable" so a message is never lost.
 */
export async function runVoiceTranslationPipeline({
  postId,
  targetLanguage,
  pace = 1.0,
  styleOverride,
  speakerOverride,
}: {
  postId: string;
  targetLanguage: string;
  pace?: number;
  styleOverride?: string | null;
  speakerOverride?: string | null;
}): Promise<VoicePipelineResult> {
  const admin = createAdminClient();

  const { data: post, error: postError } = await admin
    .from("posts")
    .select("*")
    .eq("id", postId)
    .maybeSingle();

  if (postError || !post) {
    throw new Error(postError?.message || "Post not found.");
  }

  const originalAudioPath = (post.audio_path as string | null) ?? null;
  const originalAudioUrl = await createSignedMediaUrl(originalAudioPath);

  if (!isAllowedPipelineLanguage(targetLanguage)) {
    return {
      status: "unavailable",
      useOriginal: true,
      cached: false,
      targetLanguage,
      detectedLanguage: (post.original_language as string | null) ?? null,
      transcript: (post.original_text as string | null) ?? null,
      translatedText: null,
      audioPath: originalAudioPath,
      audioUrl: originalAudioUrl,
      model: null,
      speaker: null,
      translationUnavailable: true,
      failedStep: "translate",
      warning: "translation unavailable",
    };
  }

  const safeTarget = targetLanguage as SarvamTtsLanguage;
  const normalizedPace =
    Number.isFinite(pace) && pace >= 0.5 && pace <= 2.0
      ? Number(pace.toFixed(2))
      : 1.0;

  let transcript =
    typeof post.original_text === "string" ? post.original_text.trim() : "";
  let detectedLanguage =
    typeof post.original_language === "string" && post.original_language.trim()
      ? post.original_language.trim()
      : null;

  // Step 2: Run STT on the server if we have audio and are missing transcript or detected language
  if (
    originalAudioPath &&
    (!transcript || !detectedLanguage || detectedLanguage === "unknown")
  ) {
    await updatePostTranslationState(admin, postId, {
      translation_status: "processing",
      translation_error: null,
    });

    const downloaded = await downloadPrivateFile(originalAudioPath);
    if (downloaded.error || !downloaded.buffer) {
      console.error(
        `[voice-pipeline] step=storage post=${postId} error=${downloaded.error}`
      );
      await updatePostTranslationState(admin, postId, {
        translation_status: "unavailable",
        translation_error: "translation unavailable",
      });
      return {
        status: "unavailable",
        useOriginal: true,
        cached: false,
        targetLanguage: safeTarget,
        detectedLanguage,
        transcript: transcript || null,
        translatedText: null,
        audioPath: originalAudioPath,
        audioUrl: originalAudioUrl,
        model: null,
        speaker: null,
        translationUnavailable: true,
        failedStep: "storage",
        warning: "translation unavailable",
      };
    }

    try {
      const ext = originalAudioPath.split(".").pop()?.toLowerCase() || "webm";
      const file = new File([new Uint8Array(downloaded.buffer)], `moment.${ext}`, {
        type: downloaded.contentType || `audio/${ext}`,
      });
      const stt = await transcribeAudio({ file, languageCode: "unknown" });
      if (!transcript && stt.transcript) {
        transcript = stt.transcript;
      }
      if (stt.languageCode && stt.languageCode !== "unknown") {
        detectedLanguage = stt.languageCode;
      }
      await updatePostTranslationState(admin, postId, {
        translation_status: "processing",
        original_text: transcript || null,
        original_language: detectedLanguage || null,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[voice-pipeline] step=stt post=${postId} error=${msg}`);
      await updatePostTranslationState(admin, postId, {
        translation_status: "unavailable",
        translation_error: "translation unavailable",
      });
      return {
        status: "unavailable",
        useOriginal: true,
        cached: false,
        targetLanguage: safeTarget,
        detectedLanguage,
        transcript: transcript || null,
        translatedText: null,
        audioPath: originalAudioPath,
        audioUrl: originalAudioUrl,
        model: null,
        speaker: null,
        translationUnavailable: true,
        failedStep: "stt",
        warning: "translation unavailable",
      };
    }
  }

  // Edge case: Empty transcript -> deliver original audio/empty and stop.
  if (!transcript) {
    await updatePostTranslationState(admin, postId, {
      translation_status: "ready",
      translation_error: null,
    });
    return {
      status: "ready",
      useOriginal: true,
      cached: false,
      targetLanguage: safeTarget,
      detectedLanguage,
      transcript: null,
      translatedText: null,
      audioPath: originalAudioPath,
      audioUrl: originalAudioUrl,
      model: null,
      speaker: null,
      translationUnavailable: false,
      failedStep: null,
      warning: null,
    };
  }

  // If we have audio with an undetectable language, keep original audio.
  // For typed text without a saved language, pass "auto" so Mayura detects it automatically.
  const effectiveSourceLanguage =
    detectedLanguage && detectedLanguage !== "unknown"
      ? detectedLanguage
      : !originalAudioPath
      ? "auto"
      : null;

  if (!effectiveSourceLanguage) {
    await updatePostTranslationState(admin, postId, {
      translation_status: "ready",
      translation_error: null,
    });
    return {
      status: "ready",
      useOriginal: true,
      cached: false,
      targetLanguage: safeTarget,
      detectedLanguage,
      transcript,
      translatedText: null,
      audioPath: originalAudioPath,
      audioUrl: originalAudioUrl,
      model: null,
      speaker: null,
      translationUnavailable: false,
      failedStep: null,
      warning: null,
    };
  }

  // Step 4: Track whether receiver preferred language matches the detected language.
  // We still run sarvam-105b jargon simplification on same-language messages (skipping Mayura);
  // if no jargon is changed, we return the original audio without calling TTS.
  const isSameLanguage =
    effectiveSourceLanguage !== "auto" &&
    effectiveSourceLanguage.toLowerCase() === safeTarget.toLowerCase();

  // Fetch sender gender & voice preference BEFORE cache check so stale wrong-gender or
  // wrong-speaker TTS cache rows regenerate automatically. Never use recipient gender.
  const { data: senderRow } = await admin
    .from("users")
    .select("gender, voice_id")
    .eq("id", post.sender_id as string)
    .maybeSingle();

  const senderGender = (senderRow?.gender as string | null) ?? null;
  const senderVoiceId = (senderRow?.voice_id as string | null) ?? null;
  const effectivePreferredVoice = speakerOverride ?? senderVoiceId ?? undefined;
  const expectedSpeaker = pickDefaultSpeaker(
    safeTarget,
    effectivePreferredVoice,
    senderGender
  );
  const effectiveStyle =
    effectiveSourceLanguage === "auto" || isAllowedPipelineLanguage(effectiveSourceLanguage)
      ? mapStyleToMayuraMode(styleOverride?.trim() || "warm")
      : "formal";
  const expectedAudioPath =
    normalizedPace === 1.0
      ? `translations/${postId}/${sanitizeKeySegment(safeTarget)}_${sanitizeKeySegment(expectedSpeaker)}.mp3`
      : `translations/${postId}/${sanitizeKeySegment(safeTarget)}_${sanitizeKeySegment(expectedSpeaker)}_${normalizedPace.toFixed(2)}.mp3`;

  // Cache check: look up by (post_id, language, style, speech_pace) AND matching speaker audio path
  const { data: cachedRows } = await admin
    .from("translations")
    .select("*")
    .eq("post_id", postId)
    .eq("language", safeTarget)
    .eq("style", effectiveStyle)
    .order("speech_pace", { ascending: true })
    .limit(10);

  const cachedMatch =
    (cachedRows ?? []).find((row) => {
      if (Number(row.speech_pace ?? 1.0) !== normalizedPace) return false;
      if (!row.text) return false;
      if (row.audio_path !== expectedAudioPath) return false;
      if ("speaker" in row && row.speaker && row.speaker !== expectedSpeaker) return false;
      return true;
    }) ?? null;

  if (cachedMatch && cachedMatch.text) {
    const cachedAudioPath = (cachedMatch.audio_path as string | null) ?? null;
    const cachedAudioUrl = await createSignedMediaUrl(cachedAudioPath);
    if (cachedAudioUrl) {
      console.info(
        `[voice-pipeline] cache=hit post=${postId} sender=${post.sender_id} gender=${senderGender ?? "unset"} speaker=${expectedSpeaker} src=${effectiveSourceLanguage} target=${safeTarget} style=${effectiveStyle} pace=${normalizedPace}`
      );
      await updatePostTranslationState(admin, postId, {
        translation_status: "ready",
        translation_error: null,
      });
      return {
        status: "ready",
        useOriginal: false,
        cached: true,
        targetLanguage: safeTarget,
        detectedLanguage,
        transcript,
        translatedText: cachedMatch.text as string,
        audioPath: cachedAudioPath,
        audioUrl: cachedAudioUrl,
        model: null,
        speaker: expectedSpeaker,
        translationUnavailable: false,
        failedStep: null,
        warning: null,
      };
    }
    // If cached row had no audio_path (or storage file missing), fall through to regenerate TTS.
  }

  // Step 5: Translate (if different language) and simplify jargon via sarvam-105b.
  let translatedText = "";
  let usedModel = isSameLanguage ? "sarvam-105b" : "mayura:v1";

  const normalizeCompare = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

  try {
    if (isSameLanguage) {
      // Same language: skip Mayura, only run sarvam-105b jargon check.
      try {
        const simplified = await simplifyJargon({
          text: transcript,
          targetLanguage: safeTarget,
          style: styleOverride?.trim() || effectiveStyle,
        });
        if (!simplified.text || normalizeCompare(simplified.text) === normalizeCompare(transcript)) {
          await updatePostTranslationState(admin, postId, {
            translation_status: "ready",
            translation_error: null,
          });
          return {
            status: "ready",
            useOriginal: true,
            cached: false,
            targetLanguage: safeTarget,
            detectedLanguage: effectiveSourceLanguage,
            transcript,
            translatedText: transcript,
            audioPath: originalAudioPath,
            audioUrl: originalAudioUrl,
            model: simplified.model,
            speaker: null,
            translationUnavailable: false,
            failedStep: null,
            warning: null,
          };
        }
        translatedText = simplified.text;
        usedModel = simplified.model;
      } catch (llmErr) {
        if (
          llmErr instanceof SarvamApiError &&
          (llmErr.status === 400 || llmErr.status === 402 || llmErr.status === 403)
        ) {
          throw llmErr;
        }
        const llmMsg = llmErr instanceof Error ? llmErr.message : String(llmErr);
        console.warn(
          `[voice-pipeline] same-language sarvam-105b check failed for post=${postId}, delivering original:`,
          llmMsg
        );
        await updatePostTranslationState(admin, postId, {
          translation_status: "ready",
          translation_error: null,
        });
        return {
          status: "ready",
          useOriginal: true,
          cached: false,
          targetLanguage: safeTarget,
          detectedLanguage: effectiveSourceLanguage,
          transcript,
          translatedText: transcript,
          audioPath: originalAudioPath,
          audioUrl: originalAudioUrl,
          model: null,
          speaker: null,
          translationUnavailable: false,
          failedStep: null,
          warning: null,
        };
      }
    } else {
      // Step 5a: Translate via POST /translate (mayura:v1 with listener style or sarvam-translate:v1 formal-only)
      const translated = await translateTextForPipeline({
        text: transcript,
        sourceLanguage: effectiveSourceLanguage,
        targetLanguage: safeTarget,
        speakerGender: senderGender,
        style: effectiveStyle,
      });
      translatedText = translated.text;
      usedModel = translated.model;

      // Step 5b: Pass translated text through sarvam-105b to simplify any jargon/acronyms
      // into everyday words while keeping already-simple messages unchanged.
      try {
        const simplified = await simplifyJargon({
          text: translatedText,
          targetLanguage: safeTarget,
          style: styleOverride?.trim() || effectiveStyle,
        });
        if (simplified.text) {
          translatedText = simplified.text;
          usedModel = `${translated.model}+${simplified.model}`;
        }
      } catch (llmErr) {
        if (
          llmErr instanceof SarvamApiError &&
          (llmErr.status === 400 || llmErr.status === 402 || llmErr.status === 403)
        ) {
          throw llmErr;
        }
        const llmMsg = llmErr instanceof Error ? llmErr.message : String(llmErr);
        console.warn(
          `[voice-pipeline] sarvam-105b jargon check failed for post=${postId}, keeping ${translated.model} output:`,
          llmMsg
        );
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[voice-pipeline] step=translate post=${postId} error=${msg}`);
    await updatePostTranslationState(admin, postId, {
      translation_status: "unavailable",
      translation_error: "translation unavailable",
    });
    return {
      status: "unavailable",
      useOriginal: true,
      cached: false,
      targetLanguage: safeTarget,
      detectedLanguage,
      transcript,
      translatedText: null,
      audioPath: originalAudioPath,
      audioUrl: originalAudioUrl,
      model: null,
      speaker: null,
      translationUnavailable: true,
      failedStep: "translate",
      warning: "translation unavailable",
    };
  }

  // Step 6: Synthesize speech with bulbul:v4-flash using the sender's gender-matched persona
  let ttsAudioPath: string | null = null;
  let ttsAudioUrl: string | null = null;
  let ttsSpeaker = expectedSpeaker;

  console.info(
    `[voice-pipeline] synth post=${postId} sender=${post.sender_id} gender=${senderGender ?? "unset"} speaker=${expectedSpeaker} src=${effectiveSourceLanguage} target=${safeTarget} style=${effectiveStyle} model=${usedModel} chars=${translatedText.length}`
  );

  try {
    const speech = await synthesizeSpeech({
      text: translatedText.slice(0, MAX_TTS_TEXT_CHARS),
      languageCode: safeTarget,
      pace: normalizedPace,
      speaker: effectivePreferredVoice,
      gender: senderGender,
      outputCodec: "mp3",
      sampleRate: 24000,
    });
    ttsSpeaker = speech.speaker;

    const storagePath =
      normalizedPace === 1.0
        ? `translations/${postId}/${sanitizeKeySegment(safeTarget)}_${sanitizeKeySegment(ttsSpeaker)}.mp3`
        : `translations/${postId}/${sanitizeKeySegment(safeTarget)}_${sanitizeKeySegment(ttsSpeaker)}_${normalizedPace.toFixed(2)}.mp3`;

    const uploaded = await uploadPrivateFile({
      path: storagePath,
      buffer: speech.audioBuffer,
      contentType: speech.contentType,
    });

    if (uploaded.error || !uploaded.path) {
      console.error(
        `[voice-pipeline] step=storage post=${postId} error=${uploaded.error}`
      );
      await upsertTranslationRow(admin, {
        post_id: postId,
        language: safeTarget,
        style: effectiveStyle,
        speech_pace: normalizedPace,
        speaker: ttsSpeaker,
        sender_gender: senderGender,
        text: translatedText,
        audio_path: null,
      });
      await updatePostTranslationState(admin, postId, {
        translation_status: "unavailable",
        translation_error: "translation unavailable",
      });
      return {
        status: "unavailable",
        useOriginal: true,
        cached: false,
        targetLanguage: safeTarget,
        detectedLanguage,
        transcript,
        translatedText,
        audioPath: originalAudioPath,
        audioUrl: originalAudioUrl,
        model: usedModel,
        speaker: ttsSpeaker,
        translationUnavailable: true,
        failedStep: "storage",
        warning: "translation unavailable",
      };
    }

    ttsAudioPath = uploaded.path;
    ttsAudioUrl = await createSignedMediaUrl(ttsAudioPath);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[voice-pipeline] step=tts post=${postId} error=${msg}`);
    await upsertTranslationRow(admin, {
      post_id: postId,
      language: safeTarget,
      style: effectiveStyle,
      speech_pace: normalizedPace,
      speaker: ttsSpeaker,
      sender_gender: senderGender,
      text: translatedText,
      audio_path: null,
    });
    await updatePostTranslationState(admin, postId, {
      translation_status: "unavailable",
      translation_error: "translation unavailable",
    });
    return {
      status: "unavailable",
      useOriginal: true,
      cached: false,
      targetLanguage: safeTarget,
      detectedLanguage,
      transcript,
      translatedText,
      audioPath: originalAudioPath,
      audioUrl: originalAudioUrl,
      model: usedModel,
      speaker: ttsSpeaker,
      translationUnavailable: true,
      failedStep: "tts",
      warning: "translation unavailable",
    };
  }

  // Persist translated text, speaker metadata & audio in cache table
  await upsertTranslationRow(admin, {
    post_id: postId,
    language: safeTarget,
    style: effectiveStyle,
    speech_pace: normalizedPace,
    speaker: ttsSpeaker,
    sender_gender: senderGender,
    text: translatedText,
    audio_path: ttsAudioPath,
  });

  // Step 7: Mark ready!
  await updatePostTranslationState(admin, postId, {
    translation_status: "ready",
    translation_error: null,
  });

  return {
    status: "ready",
    useOriginal: false,
    cached: false,
    targetLanguage: safeTarget,
    detectedLanguage,
    transcript,
    translatedText,
    audioPath: ttsAudioPath,
    audioUrl: ttsAudioUrl,
    model: usedModel,
    speaker: ttsSpeaker,
    translationUnavailable: false,
    failedStep: null,
    warning: null,
  };
}
