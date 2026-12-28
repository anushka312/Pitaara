import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/server";
import { getNextReleaseAt } from "@/lib/circles";
import { getJoinedCircle } from "@/lib/circles-server";
import { isAllowedPipelineLanguage, mapStyleToMayuraMode } from "@/lib/sarvam";
import { createAdminClient } from "@/lib/supabase/admin";
import { isValidUuid } from "@/lib/validation";
import {
  runVoiceTranslationPipeline,
  updatePostTranslationState,
} from "@/lib/voice-pipeline";

/**
 * POST /api/posts/[id]/share
 * Shares a draft post with its circle. Only the sender can share their own draft.
 * - For delivery = "now": release_at stays null (visible immediately).
 * - For delivery = "recap": sets release_at to the circle's next recap day/time
 *   in its timezone (hidden from everyone else until then, with no cron job).
 * - For voice posts: runs the server-side Sarvam translation pipeline for each
 *   receiver's preferred language and marks the message "ready" (or "unavailable"
 *   with original audio preserved — never loses a message).
 */
export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiProfile();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid post id." }, { status: 400 });
  }
  const admin = createAdminClient();

  const { data: post } = await admin
    .from("posts")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!post) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }

  if (post.sender_id !== auth.profile.id) {
    return NextResponse.json(
      { error: "Only the sender can share this draft." },
      { status: 403 }
    );
  }

  const joined = await getJoinedCircle(post.circle_id as string, auth.profile.id);
  if (!joined) {
    return NextResponse.json(
      { error: "You must be a joined member of this circle." },
      { status: 403 }
    );
  }

  if (post.delivery === "recap" && joined.circle.type === "direct") {
    return NextResponse.json(
      { error: "Pitaara weekly boxes are only available for groups, not direct chats." },
      { status: 400 }
    );
  }

  if (post.status === "shared") {
    return NextResponse.json({ post, already_shared: true });
  }

  if (!post.original_text && !post.audio_path && !post.photo_path) {
    return NextResponse.json(
      { error: "Add a message, voice clip, or photo before sharing." },
      { status: 400 }
    );
  }

  const releaseAt =
    post.delivery === "recap"
      ? getNextReleaseAt({
          recapDay: joined.circle.recap_day,
          recapTime: joined.circle.recap_time,
          timezone: joined.circle.timezone,
        })
      : null;

  const { data: shared, error } = await admin
    .from("posts")
    .update({ status: "shared", release_at: releaseAt })
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    console.error("POST /api/posts/[id]/share error:", error.message);
    return NextResponse.json(
      { error: "Could not share this post right now." },
      { status: 500 }
    );
  }

  let translationUnavailable = false;
  let translationStatus: "none" | "processing" | "ready" | "unavailable" = "none";

  // Trigger server-side translation pipeline for BOTH voice and text posts across receivers' languages
  if (shared.audio_path || shared.original_text) {
    translationStatus = "processing";
    await updatePostTranslationState(admin, id, {
      translation_status: "processing",
      translation_error: null,
    });

    const { data: members } = await admin
      .from("circle_members")
      .select("user_id")
      .eq("circle_id", post.circle_id as string)
      .neq("user_id", auth.profile.id);

    const receiverIds = (members ?? []).map((m) => m.user_id as string);
    if (receiverIds.length > 0) {
      const { data: receivers } = await admin
        .from("users")
        .select("id, language, style")
        .in("id", receiverIds);

      const targetMap = new Map<string, { language: string; style: string }>();
      for (const r of receivers ?? []) {
        const lang = (r.language as string | null) ?? "en-IN";
        if (!isAllowedPipelineLanguage(lang)) continue;
        const normalizedStyle = mapStyleToMayuraMode((r.style as string | null) ?? "warm");
        targetMap.set(`${lang}:${normalizedStyle}`, {
          language: lang,
          style: normalizedStyle,
        });
      }

      const targets = Array.from(targetMap.values());
      if (targets.length > 0) {
        const settled = await Promise.allSettled(
          targets.map((target) =>
            runVoiceTranslationPipeline({
              postId: id,
              targetLanguage: target.language,
              styleOverride: target.style,
            })
          )
        );
        translationUnavailable = settled.some(
          (entry) => entry.status === "rejected" || entry.value.translationUnavailable
        );
        translationStatus = translationUnavailable ? "unavailable" : "ready";
      } else {
        translationStatus = "ready";
        await updatePostTranslationState(admin, id, {
          translation_status: "ready",
          translation_error: null,
        });
      }
    } else {
      translationStatus = "ready";
      await updatePostTranslationState(admin, id, {
        translation_status: "ready",
        translation_error: null,
      });
    }
  }

  const { data: finalPost } = await admin
    .from("posts")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  return NextResponse.json({
    post: finalPost ?? shared,
    scheduled_for: releaseAt,
    translation_status: translationStatus,
    translation_unavailable: translationUnavailable,
  });
}
