import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/server";
import {
  getJoinedCircle,
  getJoinedCircleIds,
  isPostReleased,
} from "@/lib/circles-server";
import {
  MAX_AUDIO_BYTES,
  MAX_AUDIO_DURATION_SECONDS,
  MAX_REWRITE_INPUT_CHARS,
  isAllowedPipelineLanguage,
  pickDefaultSpeaker,
} from "@/lib/sarvam";
import { updatePostTranslationState } from "@/lib/voice-pipeline";
import {
  createSignedMediaUrl,
  createSignedMediaUrls,
  uploadPrivateFile,
} from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Post, PostDelivery, PostKind } from "@/lib/types";
import {
  MAX_PHOTO_BYTES,
  getSafeAudioExtension,
  getSafeImageExtension,
  isSafeStoragePath,
  isValidAudioFile,
  isValidImageFile,
  isValidUuid,
} from "@/lib/validation";

function isPostKind(value: unknown): value is PostKind {
  return value === "text" || value === "voice";
}

function isPostDelivery(value: unknown): value is PostDelivery {
  return value === "now" || value === "recap";
}

/**
 * GET /api/posts?circle_id=...&order=asc|desc
 * - If circle_id is provided, checks joined membership in that circle.
 * - Drafts and unreleased recap posts are ONLY visible to their sender.
 * - Returns short-lived signed URLs for private audio/photo files.
 */
export async function GET(request: Request) {
  const auth = await requireApiProfile();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const circleId = searchParams.get("circle_id")?.trim() || null;
  const order = searchParams.get("order") === "asc" ? "asc" : "desc";
  const deliveryParam = searchParams.get("delivery")?.trim().toLowerCase();
  const deliveryFilter: "now" | "recap" | "all" =
    deliveryParam === "all" || deliveryParam === "recap" ? deliveryParam : "now";

  let targetCircleIds: string[];
  if (circleId) {
    if (!isValidUuid(circleId)) {
      return NextResponse.json({ error: "Invalid circle_id." }, { status: 400 });
    }
    const joined = await getJoinedCircle(circleId, auth.profile.id);
    if (!joined) {
      return NextResponse.json(
        { error: "You must be a joined member of this circle to view its messages." },
        { status: 403 }
      );
    }
    targetCircleIds = [circleId];
  } else {
    targetCircleIds = await getJoinedCircleIds(auth.profile.id);
    if (targetCircleIds.length === 0) {
      return NextResponse.json({ posts: [] });
    }
  }

  const admin = createAdminClient();
  let query = admin
    .from("posts")
    .select("*")
    .in("circle_id", targetCircleIds)
    .order("created_at", { ascending: order === "asc" })
    .limit(100);

  if (deliveryFilter !== "all") {
    query = query.eq("delivery", deliveryFilter);
  }

  const { data: rawPosts, error } = await query;

  if (error) {
    console.error("GET /api/posts error:", error.message);
    return NextResponse.json(
      { error: "Could not load messages right now." },
      { status: 500 }
    );
  }

  // Strictly filter out other people's drafts and unreleased recap posts
  const visiblePosts = ((rawPosts ?? []) as Post[]).filter((post) => {
    if (deliveryFilter === "now" && post.delivery === "recap") return false;
    if (post.sender_id === auth.profile.id) return true;
    return post.status === "shared" && isPostReleased(post.release_at);
  });

  if (visiblePosts.length === 0) {
    return NextResponse.json({ posts: [] });
  }

  const senderIds = Array.from(new Set(visiblePosts.map((p) => p.sender_id)));
  const circleIds = Array.from(new Set(visiblePosts.map((p) => p.circle_id)));
  const replyIds = Array.from(
    new Set(visiblePosts.map((p) => p.reply_to).filter((id): id is string => Boolean(id)))
  );

  const postIds = visiblePosts.map((p) => p.id);
  const viewerLanguage = auth.profile.language || "en-IN";

  const [
    { data: senders },
    { data: circles },
    { data: replyTargets },
    { data: saveRows },
    { data: translationRows },
  ] = await Promise.all([
    admin
      .from("users")
      .select("id, name, username, phone, photo_path, gender")
      .in("id", senderIds),
    admin.from("circles").select("id, name, type").in("id", circleIds),
    replyIds.length > 0
      ? admin
          .from("posts")
          .select("id, sender_id, original_text, kind, status, release_at")
          .in("id", replyIds)
      : Promise.resolve({ data: [] }),
    admin
      .from("saves")
      .select("post_id")
      .eq("user_id", auth.profile.id)
      .in("post_id", postIds),
    admin
      .from("translations")
      .select("post_id, language, style, speech_pace, text, audio_path")
      .in("post_id", postIds)
      .eq("language", viewerLanguage),
  ]);

  const senderGenderById = new Map<string, string | null>(
    (senders ?? []).map((s) => [s.id as string, (s.gender as string | null) ?? null])
  );
  const postById = new Map(visiblePosts.map((p) => [p.id, p]));

  const bestTranslationByPost = new Map<
    string,
    {
      language: string;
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

    // For voice posts that have audio, verify the cached audio matches the sender's speaker.
    // Still allow text-only cached rows as a fallback (e.g. if TTS failed).
    if (audioPath && postObj.kind === "voice" && isAllowedPipelineLanguage(viewerLanguage)) {
      const senderGender = senderGenderById.get(postObj.sender_id) ?? null;
      const expectedSpeaker = pickDefaultSpeaker(viewerLanguage, undefined, senderGender);
      const speakerTag = `_${expectedSpeaker.toLowerCase().replace(/[^a-z0-9_-]/g, "_")}`;
      if (!audioPath.includes(speakerTag)) {
        continue;
      }
    }

    const candidate = {
      language: (row.language as string) || viewerLanguage,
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
    const existingIsNormal = existing.speech_pace === 1.0;
    const candidateIsNormal = candidate.speech_pace === 1.0;
    if (
      (!existingHasAudio && candidateHasAudio) ||
      (existingHasAudio === candidateHasAudio && !existingIsNormal && candidateIsNormal)
    ) {
      bestTranslationByPost.set(pid, candidate);
    }
  }

  const signedMap = await createSignedMediaUrls([
    ...visiblePosts.flatMap((p) => [p.audio_path, p.photo_path]),
    ...(senders ?? []).map((s) => (s.photo_path as string | null) ?? null),
    ...Array.from(bestTranslationByPost.values()).map((tr) => tr.audio_path),
  ]);

  const savedSet = new Set((saveRows ?? []).map((s) => s.post_id as string));

  const senderMap = new Map(
    (senders ?? []).map((s) => [s.id as string, s])
  );
  const circleMap = new Map(
    (circles ?? []).map((c) => [c.id as string, c])
  );
  const replyMap = new Map(
    (replyTargets ?? [])
      .filter(
        (r) =>
          r.sender_id === auth.profile.id ||
          (r.status === "shared" &&
            isPostReleased((r.release_at as string | null) ?? null))
      )
      .map((r) => [r.id as string, r])
  );

  const posts = visiblePosts.map((post) => {
    const sender = senderMap.get(post.sender_id);
    const circle = circleMap.get(post.circle_id);
    const replyTarget = post.reply_to ? replyMap.get(post.reply_to) : null;
    const senderPhotoPath = (sender?.photo_path as string | null) ?? null;
    const cachedTranslation = bestTranslationByPost.get(post.id) ?? null;
    const translatedAudioUrl = cachedTranslation?.audio_path
      ? signedMap.get(cachedTranslation.audio_path) ?? null
      : null;

    return {
      ...post,
      is_mine: post.sender_id === auth.profile.id,
      saved_by_me: savedSet.has(post.id),
      sender: sender
        ? {
            id: sender.id as string,
            name: sender.name as string,
            username: sender.username as string,
            phone: (sender.phone as string | null) ?? null,
            photo_url: senderPhotoPath ? signedMap.get(senderPhotoPath) ?? null : null,
          }
        : null,
      circle: circle
        ? {
            id: circle.id as string,
            name: (circle.name as string | null) ?? null,
            type: circle.type as string,
          }
        : null,
      reply_preview: replyTarget
        ? {
            id: replyTarget.id as string,
            kind: replyTarget.kind as string,
            original_text: (replyTarget.original_text as string | null) ?? null,
          }
        : null,
      audio_url: post.audio_path ? signedMap.get(post.audio_path) ?? null : null,
      photo_url: post.photo_path ? signedMap.get(post.photo_path) ?? null : null,
      translation: cachedTranslation
        ? {
            text: cachedTranslation.text,
            audio_url: translatedAudioUrl,
            language: cachedTranslation.language,
            speech_pace: cachedTranslation.speech_pace,
            cached: true,
          }
        : null,
    };
  });

  return NextResponse.json({ posts });
}

/**
 * POST /api/posts
 * Creates a NEW draft post (text or voice). Posts always start as status = "draft"
 * so the sender can review/edit before calling POST /api/posts/[id]/share.
 */
export async function POST(request: Request) {
  const auth = await requireApiProfile();
  if (!auth.ok) return auth.response;

  const contentType = request.headers.get("content-type") ?? "";
  let circleId = "";
  let kind: unknown = "text";
  let delivery: unknown = "now";
  let originalText: string | null = null;
  let originalLanguage: string | null = null;
  let replyTo: string | null = null;
  let audioPath: string | null = null;
  let photoPath: string | null = null;
  let uploadFile: File | null = null;
  let photoFile: File | null = null;
  let durationSecondsRaw: string | number | null = null;

  if (contentType.includes("multipart/form-data")) {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json(
        { error: "Could not read the uploaded form data." },
        { status: 400 }
      );
    }

    circleId = String(formData.get("circle_id") ?? "").trim();
    kind = String(formData.get("kind") ?? "text").trim();
    delivery = String(formData.get("delivery") ?? "now").trim();
    const rawText = formData.get("original_text");
    originalText = typeof rawText === "string" && rawText.trim() ? rawText.trim() : null;
    const rawLang = formData.get("original_language");
    originalLanguage = typeof rawLang === "string" && rawLang.trim() ? rawLang.trim() : null;
    const rawReply = formData.get("reply_to");
    replyTo = typeof rawReply === "string" && rawReply.trim() ? rawReply.trim() : null;
    const rawDuration = formData.get("duration_seconds");
    if (typeof rawDuration === "string" && rawDuration.trim()) {
      durationSecondsRaw = rawDuration.trim();
    }
    const fileEntry = formData.get("file");
    if (fileEntry instanceof File && fileEntry.size > 0) {
      uploadFile = fileEntry;
    }
    const photoEntry = formData.get("photo");
    if (photoEntry instanceof File && photoEntry.size > 0) {
      photoFile = photoEntry;
    }
  } else {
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

    circleId = typeof body.circle_id === "string" ? body.circle_id.trim() : "";
    kind = body.kind ?? "text";
    delivery = body.delivery ?? "now";
    originalText =
      typeof body.original_text === "string" && body.original_text.trim()
        ? body.original_text.trim()
        : null;
    originalLanguage =
      typeof body.original_language === "string" && body.original_language.trim()
        ? body.original_language.trim()
        : null;
    replyTo =
      typeof body.reply_to === "string" && body.reply_to.trim()
        ? body.reply_to.trim()
        : null;
    audioPath =
      typeof body.audio_path === "string" && body.audio_path.trim()
        ? body.audio_path.trim()
        : null;
    photoPath =
      typeof body.photo_path === "string" && body.photo_path.trim()
        ? body.photo_path.trim()
        : null;
  }

  if (!circleId || !isValidUuid(circleId)) {
    return NextResponse.json({ error: "Please provide a valid circle_id." }, { status: 400 });
  }

  if (replyTo && !isValidUuid(replyTo)) {
    return NextResponse.json({ error: "Invalid reply_to post id." }, { status: 400 });
  }

  const requiredStoragePrefix = `posts/${circleId}/${auth.profile.id}/`;
  if (audioPath && !isSafeStoragePath(audioPath, requiredStoragePrefix)) {
    return NextResponse.json(
      { error: "Invalid audio_path. Upload audio directly or use your own file path." },
      { status: 400 }
    );
  }
  if (photoPath && !isSafeStoragePath(photoPath, requiredStoragePrefix)) {
    return NextResponse.json(
      { error: "Invalid photo_path. Upload photos directly or use your own file path." },
      { status: 400 }
    );
  }

  if (!isPostKind(kind)) {
    return NextResponse.json(
      { error: 'Post kind must be "text" or "voice".' },
      { status: 400 }
    );
  }

  if (!isPostDelivery(delivery)) {
    return NextResponse.json(
      { error: 'Post delivery must be "now" or "recap".' },
      { status: 400 }
    );
  }

  const joined = await getJoinedCircle(circleId, auth.profile.id);
  if (!joined) {
    return NextResponse.json(
      { error: "You must be a joined member of this circle to post here." },
      { status: 403 }
    );
  }

  if (delivery === "recap" && joined.circle.type === "direct") {
    return NextResponse.json(
      { error: "Pitaara weekly boxes are only available for groups, not direct chats." },
      { status: 400 }
    );
  }

  if (originalText && originalText.length > MAX_REWRITE_INPUT_CHARS) {
    return NextResponse.json(
      { error: `Message is too long (max ${MAX_REWRITE_INPUT_CHARS} characters).` },
      { status: 400 }
    );
  }

  if (kind === "text" && !originalText && !photoFile && !photoPath) {
    return NextResponse.json(
      { error: "Please write a message or attach a photo before saving your draft." },
      { status: 400 }
    );
  }

  if (kind === "voice" && !uploadFile && !audioPath && !originalText) {
    return NextResponse.json(
      { error: "Please attach a voice clip or transcript for a voice moment." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();

  if (replyTo) {
    const { data: target } = await admin
      .from("posts")
      .select("id, circle_id, sender_id, status, release_at")
      .eq("id", replyTo)
      .maybeSingle();

    if (!target || target.circle_id !== circleId) {
      return NextResponse.json(
        { error: "The message you are replying to was not found in this circle." },
        { status: 404 }
      );
    }

    const canSeeTarget =
      target.sender_id === auth.profile.id ||
      (target.status === "shared" &&
        isPostReleased((target.release_at as string | null) ?? null));
    if (!canSeeTarget) {
      return NextResponse.json(
        { error: "You cannot reply to a message you do not have access to." },
        { status: 403 }
      );
    }
  }

  const warnings: string[] = [];
  if (durationSecondsRaw !== null) {
    const duration = Number(durationSecondsRaw);
    if (!Number.isFinite(duration) || duration <= 0) {
      return NextResponse.json(
        { error: "duration_seconds must be a positive number." },
        { status: 400 }
      );
    }
    if (duration > MAX_AUDIO_DURATION_SECONDS) {
      return NextResponse.json(
        {
          error: `Audio clip is too long (${duration.toFixed(1)}s). Maximum length is ${MAX_AUDIO_DURATION_SECONDS} seconds.`,
        },
        { status: 400 }
      );
    }
  }

  if (uploadFile) {
    if (uploadFile.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { error: "Audio file is too large. Please keep uploads under 10 MB." },
        { status: 413 }
      );
    }
    if (!isValidAudioFile(uploadFile)) {
      return NextResponse.json(
        { error: "Unsupported audio format. Please upload WAV, MP3, M4A, AAC, OGG, OPUS, FLAC, or WebM." },
        { status: 400 }
      );
    }
    const ext = getSafeAudioExtension(uploadFile);
    const storagePath = `posts/${circleId}/${auth.profile.id}/${randomUUID()}.${ext}`;
    const buffer = Buffer.from(await uploadFile.arrayBuffer());
    const cleanAudioType = (uploadFile.type || "audio/webm").split(";")[0].trim() || "audio/webm";
    const uploaded = await uploadPrivateFile({
      path: storagePath,
      buffer,
      contentType: cleanAudioType,
    });
    if (uploaded.error) {
      warnings.push(
        "Audio upload failed. Make sure the private 'pitaara-media' bucket exists in Supabase Storage."
      );
    } else {
      audioPath = uploaded.path;
    }
  }

  if (photoFile) {
    if (photoFile.size > MAX_PHOTO_BYTES) {
      return NextResponse.json(
        { error: "Photo is too large. Please keep images under 5 MB." },
        { status: 413 }
      );
    }
    if (!isValidImageFile(photoFile)) {
      return NextResponse.json(
        { error: "Unsupported photo format. Please upload JPG, PNG, WebP, or GIF." },
        { status: 400 }
      );
    }
    const ext = getSafeImageExtension(photoFile);
    const storagePath = `posts/${circleId}/${auth.profile.id}/photo_${randomUUID()}.${ext}`;
    const buffer = Buffer.from(await photoFile.arrayBuffer());
    const uploaded = await uploadPrivateFile({
      path: storagePath,
      buffer,
      contentType: photoFile.type || `image/${ext === "jpg" ? "jpeg" : ext}`,
    });
    if (uploaded.error) {
      warnings.push(
        "Photo upload failed. Make sure the private 'pitaara-media' bucket exists in Supabase Storage."
      );
    } else {
      photoPath = uploaded.path;
    }
  }

  const { data: created, error: insertError } = await admin
    .from("posts")
    .insert({
      circle_id: circleId,
      sender_id: auth.profile.id,
      reply_to: replyTo,
      kind,
      audio_path: audioPath,
      photo_path: photoPath,
      original_text: originalText,
      original_language: originalLanguage ?? (kind === "voice" ? auth.profile.language : null),
      delivery,
      release_at: null,
      status: "draft",
    })
    .select("*")
    .single();

  if (insertError) {
    console.error("POST /api/posts insert error:", insertError.message);
    return NextResponse.json(
      { error: "Could not save your draft right now." },
      { status: 500 }
    );
  }

  if (kind === "voice" && audioPath) {
    await updatePostTranslationState(admin, created.id as string, {
      translation_status: "processing",
      translation_error: null,
    });
  }

  const [audioUrl, photoUrl] = await Promise.all([
    createSignedMediaUrl(created.audio_path as string | null),
    createSignedMediaUrl(created.photo_path as string | null),
  ]);

  return NextResponse.json(
    {
      post: {
        ...created,
        is_mine: true,
        saved_by_me: false,
        audio_url: audioUrl,
        photo_url: photoUrl,
      },
      warning: warnings.length > 0 ? warnings.join(" ") : null,
    },
    { status: 201 }
  );
}

/**
 * PATCH /api/posts
 * Lets the sender edit their own draft post before sharing.
 */
export async function PATCH(request: Request) {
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

  const postId = typeof body.id === "string" ? body.id.trim() : "";
  if (!postId || !isValidUuid(postId)) {
    return NextResponse.json({ error: "Please provide a valid post id." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("posts")
    .select("*")
    .eq("id", postId)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }

  if (existing.sender_id !== auth.profile.id) {
    return NextResponse.json(
      { error: "You can only edit your own drafts." },
      { status: 403 }
    );
  }

  if (existing.status !== "draft") {
    return NextResponse.json(
      { error: "Shared posts can no longer be edited." },
      { status: 400 }
    );
  }

  const updates: Record<string, unknown> = {};

  if ("original_text" in body) {
    const raw =
      typeof body.original_text === "string" ? body.original_text.trim() : "";
    if (raw.length > MAX_REWRITE_INPUT_CHARS) {
      return NextResponse.json(
        { error: `Message is too long (max ${MAX_REWRITE_INPUT_CHARS} characters).` },
        { status: 400 }
      );
    }
    if (existing.kind === "text" && raw.length === 0) {
      return NextResponse.json(
        { error: "A text post cannot be empty." },
        { status: 400 }
      );
    }
    updates.original_text = raw || null;
  }

  if ("original_language" in body) {
    updates.original_language =
      typeof body.original_language === "string" && body.original_language.trim()
        ? body.original_language.trim()
        : null;
  }

  if ("delivery" in body) {
    if (!isPostDelivery(body.delivery)) {
      return NextResponse.json(
        { error: 'Delivery must be "now" or "recap".' },
        { status: 400 }
      );
    }
    updates.delivery = body.delivery;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ post: existing });
  }

  const { data: updated, error: updateError } = await admin
    .from("posts")
    .update(updates)
    .eq("id", postId)
    .select("*")
    .single();

  if (updateError) {
    console.error("PATCH /api/posts error:", updateError.message);
    return NextResponse.json(
      { error: "Could not update your draft right now." },
      { status: 500 }
    );
  }

  return NextResponse.json({ post: updated });
}
