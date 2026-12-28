import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/server";
import { getJoinedCircle, isPostReleased } from "@/lib/circles-server";
import {
  isAllowedPipelineLanguage,
  mapStyleToMayuraMode,
  pickDefaultSpeaker,
} from "@/lib/sarvam";
import { createSignedMediaUrls } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Post } from "@/lib/types";
import { isValidUuid } from "@/lib/validation";

/**
 * GET /api/saves — lists the signed-in user's saved moments with fresh signed URLs.
 * Only returns posts the user still has access to (own posts, or shared & released
 * posts inside circles they are currently a joined member of).
 */
export async function GET() {
  const auth = await requireApiProfile();
  if (!auth.ok) return auth.response;

  const admin = createAdminClient();
  const { data: saveRows, error: savesError } = await admin
    .from("saves")
    .select("post_id, created_at")
    .eq("user_id", auth.profile.id)
    .order("created_at", { ascending: false });

  if (savesError) {
    console.error("GET /api/saves error:", savesError.message);
    return NextResponse.json(
      { error: "Could not load your saved moments right now." },
      { status: 500 }
    );
  }

  if (!saveRows || saveRows.length === 0) {
    return NextResponse.json({ saves: [] });
  }

  const savedAtMap = new Map(
    saveRows.map((row) => [row.post_id as string, row.created_at as string])
  );
  const postIds = saveRows.map((row) => row.post_id as string);

  const [{ data: rawPosts }, { data: memberships }] = await Promise.all([
    admin.from("posts").select("*").in("id", postIds),
    admin
      .from("circle_members")
      .select("circle_id")
      .eq("user_id", auth.profile.id)
      .eq("status", "joined"),
  ]);

  const joinedSet = new Set((memberships ?? []).map((m) => m.circle_id as string));

  const accessiblePosts = ((rawPosts ?? []) as Post[]).filter((post) => {
    if (post.sender_id === auth.profile.id) return true;
    return (
      joinedSet.has(post.circle_id) &&
      post.status === "shared" &&
      isPostReleased(post.release_at)
    );
  });

  if (accessiblePosts.length === 0) {
    return NextResponse.json({ saves: [] });
  }

  const senderIds = Array.from(new Set(accessiblePosts.map((p) => p.sender_id)));
  const circleIds = Array.from(new Set(accessiblePosts.map((p) => p.circle_id)));
  const accessiblePostIds = accessiblePosts.map((p) => p.id);
  const viewerLanguage = auth.profile.language || "en-IN";
  const viewerStyle = mapStyleToMayuraMode(auth.profile.style || "warm");

  const [{ data: senders }, { data: circles }, { data: translationRows }] =
    await Promise.all([
      admin
        .from("users")
        .select("id, name, username, gender, voice_id")
        .in("id", senderIds),
      admin.from("circles").select("id, name, type").in("id", circleIds),
      admin
        .from("translations")
        .select("post_id, language, style, speech_pace, text, audio_path")
        .in("post_id", accessiblePostIds)
        .eq("language", viewerLanguage),
    ]);

  const senderMap = new Map((senders ?? []).map((s) => [s.id as string, s]));
  const circleMap = new Map((circles ?? []).map((c) => [c.id as string, c]));
  const postById = new Map(accessiblePosts.map((p) => [p.id, p]));

  const bestTranslationByPost = new Map<
    string,
    {
      language: string;
      style: string;
      speech_pace: number;
      text: string;
      audio_path: string | null;
    }
  >();

  for (const row of translationRows ?? []) {
    const pid = row.post_id as string;
    const text = (row.text as string | null) ?? "";
    const audioPath = (row.audio_path as string | null) ?? null;
    if (!text.trim()) continue;
    const postObj = postById.get(pid);
    if (!postObj) continue;

    if (audioPath && postObj.kind === "voice" && isAllowedPipelineLanguage(viewerLanguage)) {
      const sender = senderMap.get(postObj.sender_id);
      const expectedSpeaker = pickDefaultSpeaker(
        viewerLanguage,
        (sender?.voice_id as string | null) ?? undefined,
        (sender?.gender as string | null) ?? null
      );
      const speakerTag = `_${expectedSpeaker.toLowerCase().replace(/[^a-z0-9_-]/g, "_")}`;
      if (!audioPath.includes(speakerTag)) {
        continue;
      }
    }

    const candidate = {
      language: (row.language as string) || viewerLanguage,
      style: (row.style as string) || viewerStyle,
      speech_pace: Number(row.speech_pace ?? 1.0),
      text,
      audio_path: audioPath,
    };
    const existing = bestTranslationByPost.get(pid);
    if (!existing) {
      bestTranslationByPost.set(pid, candidate);
      continue;
    }
    const existingHasAudio = Boolean(existing.audio_path);
    const candidateHasAudio = Boolean(candidate.audio_path);
    const existingStyleMatch = existing.style === viewerStyle;
    const candidateStyleMatch = candidate.style === viewerStyle;
    const existingIsNormal = existing.speech_pace === 1.0;
    const candidateIsNormal = candidate.speech_pace === 1.0;
    if (
      (!existingHasAudio && candidateHasAudio) ||
      (existingHasAudio === candidateHasAudio && !existingStyleMatch && candidateStyleMatch) ||
      (existingHasAudio === candidateHasAudio &&
        existingStyleMatch === candidateStyleMatch &&
        !existingIsNormal &&
        candidateIsNormal)
    ) {
      bestTranslationByPost.set(pid, candidate);
    }
  }

  const signedMap = await createSignedMediaUrls([
    ...accessiblePosts.flatMap((p) => [p.audio_path, p.photo_path]),
    ...Array.from(bestTranslationByPost.values()).map((tr) => tr.audio_path),
  ]);

  const ordered = postIds
    .map((id) => accessiblePosts.find((p) => p.id === id))
    .filter((p): p is Post => Boolean(p))
    .map((post) => {
      const sender = senderMap.get(post.sender_id);
      const circle = circleMap.get(post.circle_id);
      const cachedTr = bestTranslationByPost.get(post.id) ?? null;
      const trAudioUrl = cachedTr?.audio_path
        ? signedMap.get(cachedTr.audio_path) ?? null
        : null;
      return {
        ...post,
        is_mine: post.sender_id === auth.profile.id,
        saved_by_me: true,
        saved_at: savedAtMap.get(post.id) ?? null,
        sender: sender
          ? {
              id: sender.id as string,
              name: sender.name as string,
              username: sender.username as string,
            }
          : null,
        circle: circle
          ? {
              id: circle.id as string,
              name: (circle.name as string | null) ?? null,
              type: circle.type as string,
            }
          : null,
        reply_preview: null,
        audio_url: post.audio_path ? signedMap.get(post.audio_path) ?? null : null,
        photo_url: post.photo_path ? signedMap.get(post.photo_path) ?? null : null,
        translation: cachedTr
          ? {
              text: cachedTr.text,
              audio_url: trAudioUrl,
              language: cachedTr.language,
              speech_pace: cachedTr.speech_pace,
              cached: true,
            }
          : null,
      };
    });

  return NextResponse.json({ saves: ordered });
}

/**
 * POST /api/saves — saves a moment for the signed-in user after checking access.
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

  const postId = typeof body.post_id === "string" ? body.post_id.trim() : "";
  if (!postId || !isValidUuid(postId)) {
    return NextResponse.json(
      { error: "Please provide a valid post_id." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: post } = await admin
    .from("posts")
    .select("id, circle_id, sender_id, status, release_at")
    .eq("id", postId)
    .maybeSingle();

  if (!post) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }

  const isSender = post.sender_id === auth.profile.id;
  if (!isSender) {
    const joined = await getJoinedCircle(post.circle_id as string, auth.profile.id);
    if (
      !joined ||
      post.status !== "shared" ||
      !isPostReleased(post.release_at as string | null)
    ) {
      return NextResponse.json(
        { error: "You do not have access to save this moment." },
        { status: 403 }
      );
    }
  }

  const { error: upsertError } = await admin.from("saves").upsert(
    {
      user_id: auth.profile.id,
      post_id: postId,
    },
    { onConflict: "user_id,post_id" }
  );

  if (upsertError) {
    console.error("POST /api/saves error:", upsertError.message);
    return NextResponse.json(
      { error: "Could not save this moment right now." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, saved: true, post_id: postId }, { status: 201 });
}

/**
 * DELETE /api/saves?post_id=... (or JSON body { post_id })
 * Removes a saved moment for the signed-in user.
 */
export async function DELETE(request: Request) {
  const auth = await requireApiProfile();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  let postId = searchParams.get("post_id")?.trim() ?? "";

  if (!postId) {
    try {
      const raw = await request.text();
      if (raw) {
        const parsed = JSON.parse(raw) as { post_id?: unknown };
        if (typeof parsed.post_id === "string") {
          postId = parsed.post_id.trim();
        }
      }
    } catch {
      // handled below
    }
  }

  if (!postId || !isValidUuid(postId)) {
    return NextResponse.json(
      { error: "Please provide a valid post_id." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("saves")
    .delete()
    .eq("user_id", auth.profile.id)
    .eq("post_id", postId);

  if (error) {
    console.error("DELETE /api/saves error:", error.message);
    return NextResponse.json(
      { error: "Could not remove saved moment right now." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, saved: false, post_id: postId });
}
