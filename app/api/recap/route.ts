import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/server";
import { getJoinedCircle, getJoinedCircleIds } from "@/lib/circles-server";
import { isAllowedPipelineLanguage, pickDefaultSpeaker } from "@/lib/sarvam";
import { createSignedMediaUrls } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Circle, Post } from "@/lib/types";
import { isValidUuid } from "@/lib/validation";

/**
 * GET /api/recap?circle_id=...
 * Returns the latest opened weekly box (release_at <= now()), grouped ONE group per person.
 * Also returns sealed waiting-box counts (no unreleased contents!) and circle metadata so
 * creators can use the "Open now" demo button.
 * No cron job needed — visibility is checked strictly by comparing release_at <= now().
 */
export async function GET(request: Request) {
  const auth = await requireApiProfile();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const circleId = searchParams.get("circle_id")?.trim() || null;

  let targetCircleIds: string[];
  if (circleId) {
    if (!isValidUuid(circleId)) {
      return NextResponse.json({ error: "Invalid circle_id." }, { status: 400 });
    }
    const joined = await getJoinedCircle(circleId, auth.profile.id);
    if (!joined) {
      return NextResponse.json(
        { error: "You must be a joined member of this circle." },
        { status: 403 }
      );
    }
    if (joined.circle.type === "direct") {
      return NextResponse.json(
        { error: "Pitaara weekly boxes are only available for groups, not direct chats." },
        { status: 400 }
      );
    }
    targetCircleIds = [circleId];
  } else {
    targetCircleIds = await getJoinedCircleIds(auth.profile.id);
    if (targetCircleIds.length === 0) {
      return NextResponse.json({
        opened_at: null,
        circle_id: circleId,
        groups: [],
        circles: [],
      });
    }
  }

  const admin = createAdminClient();
  const nowMs = Date.now();

  const { data: circleRows } = await admin
    .from("circles")
    .select("id, name, type, invite_code, created_by, recap_day, recap_time, timezone")
    .in("id", targetCircleIds)
    .neq("type", "direct");

  const groupCircles = (circleRows ?? []) as Circle[];
  const groupCircleIds = groupCircles.map((c) => c.id);
  if (groupCircleIds.length === 0) {
    return NextResponse.json({
      opened_at: null,
      circle_id: circleId,
      groups: [],
      circles: [],
    });
  }

  const { data: recapPosts, error: postsError } = await admin
    .from("posts")
    .select("*")
    .in("circle_id", groupCircleIds)
    .eq("delivery", "recap")
    .eq("status", "shared")
    .not("release_at", "is", null)
    .order("release_at", { ascending: false })
    .order("created_at", { ascending: true });

  if (postsError) {
    console.error("GET /api/recap error:", postsError.message);
    return NextResponse.json(
      { error: "Could not load your weekly box right now." },
      { status: 500 }
    );
  }

  const allSharedRecap = (recapPosts ?? []) as Post[];
  const openedPosts = allSharedRecap.filter(
    (p) => p.release_at && new Date(p.release_at).getTime() <= nowMs
  );
  const waitingPosts = allSharedRecap.filter(
    (p) => p.release_at && new Date(p.release_at).getTime() > nowMs
  );

  // Build sealed box summaries per circle (counts & next opening time only — never unreleased content)
  const circlesSummary = groupCircles.map((circle) => {
    const waitingForCircle = waitingPosts.filter((p) => p.circle_id === circle.id);
    const openedForCircle = openedPosts.filter((p) => p.circle_id === circle.id);
    const nextReleaseAt =
      waitingForCircle.length > 0
        ? waitingForCircle
            .map((p) => p.release_at as string)
            .sort((a, b) => new Date(a).getTime() - new Date(b).getTime())[0]
        : null;
    const lastOpenedAt =
      openedForCircle.length > 0 ? (openedForCircle[0].release_at as string) : null;

    return {
      id: circle.id,
      name: circle.name,
      type: circle.type,
      recap_day: circle.recap_day,
      recap_time: circle.recap_time,
      timezone: circle.timezone,
      is_creator: circle.created_by === auth.profile.id,
      waiting_count: waitingForCircle.length,
      next_release_at: nextReleaseAt,
      last_opened_at: lastOpenedAt,
    };
  });

  if (openedPosts.length === 0) {
    return NextResponse.json({
      opened_at: null,
      circle_id: circleId,
      groups: [],
      circles: circlesSummary,
    });
  }

  // Pick the latest opened box timestamp (all posts sharing that exact release_at)
  const latestOpenedAt = openedPosts[0].release_at as string;
  const latestMs = new Date(latestOpenedAt).getTime();
  const latestBoxPosts = openedPosts.filter(
    (p) => p.release_at && new Date(p.release_at).getTime() === latestMs
  );

  const senderIds = Array.from(new Set(latestBoxPosts.map((p) => p.sender_id)));
  const boxCircleIds = Array.from(new Set(latestBoxPosts.map((p) => p.circle_id)));

  const boxPostIds = latestBoxPosts.map((p) => p.id);
  const viewerLanguage = auth.profile.language || "en-IN";

  const [{ data: senders }, { data: saveRows }, { data: translationRows }] =
    await Promise.all([
      admin
        .from("users")
        .select("id, name, username, phone, photo_path, gender")
        .in("id", senderIds),
      admin
        .from("saves")
        .select("post_id")
        .eq("user_id", auth.profile.id)
        .in("post_id", boxPostIds),
      admin
        .from("translations")
        .select("post_id, language, style, speech_pace, text, audio_path")
        .in("post_id", boxPostIds)
        .eq("language", viewerLanguage),
    ]);

  const senderGenderById = new Map<string, string | null>(
    (senders ?? []).map((s) => [s.id as string, (s.gender as string | null) ?? null])
  );
  const postSenderById = new Map<string, string>(
    latestBoxPosts.map((p) => [p.id, p.sender_id])
  );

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
    if (!text.trim() || !audioPath) continue;

    // Ensure cached TTS audio matches the sender's gender-selected speaker
    if (isAllowedPipelineLanguage(viewerLanguage)) {
      const senderId = postSenderById.get(pid);
      const senderGender = senderId ? senderGenderById.get(senderId) ?? null : null;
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
    const existingIsNormal = existing.speech_pace === 1.0;
    const candidateIsNormal = candidate.speech_pace === 1.0;
    if (!existingIsNormal && candidateIsNormal) {
      bestTranslationByPost.set(pid, candidate);
    }
  }

  const signedMap = await createSignedMediaUrls([
    ...latestBoxPosts.flatMap((p) => [p.audio_path, p.photo_path]),
    ...(senders ?? []).map((s) => (s.photo_path as string | null) ?? null),
    ...Array.from(bestTranslationByPost.values()).map((tr) => tr.audio_path),
  ]);

  const savedSet = new Set((saveRows ?? []).map((s) => s.post_id as string));

  const senderMap = new Map((senders ?? []).map((s) => [s.id as string, s]));
  const circleMap = new Map(
    groupCircles
      .filter((c) => boxCircleIds.includes(c.id))
      .map((c) => [c.id, c])
  );

  // Group strictly ONE group per person
  const groupMap = new Map<
    string,
    {
      sender: {
        id: string;
        name: string;
        username: string;
        phone: string | null;
        photo_url: string | null;
      };
      posts: Array<Record<string, unknown>>;
    }
  >();

  for (const post of latestBoxPosts) {
    const senderRow = senderMap.get(post.sender_id);
    const senderPhotoPath = (senderRow?.photo_path as string | null) ?? null;
    const sender = senderRow
      ? {
          id: senderRow.id as string,
          name: senderRow.name as string,
          username: senderRow.username as string,
          phone: (senderRow.phone as string | null) ?? null,
          photo_url: senderPhotoPath ? signedMap.get(senderPhotoPath) ?? null : null,
        }
      : {
          id: post.sender_id,
          name: "Member",
          username: "member",
          phone: null,
          photo_url: null,
        };
    const circle = circleMap.get(post.circle_id);
    const cachedTranslation = bestTranslationByPost.get(post.id) ?? null;
    const translatedAudioUrl = cachedTranslation?.audio_path
      ? signedMap.get(cachedTranslation.audio_path) ?? null
      : null;

    const hydratedPost = {
      ...post,
      is_mine: post.sender_id === auth.profile.id,
      saved_by_me: savedSet.has(post.id),
      sender,
      circle: circle
        ? { id: circle.id, name: circle.name, type: circle.type }
        : null,
      reply_preview: null,
      audio_url: post.audio_path ? signedMap.get(post.audio_path) ?? null : null,
      photo_url: post.photo_path ? signedMap.get(post.photo_path) ?? null : null,
      translation:
        cachedTranslation && (translatedAudioUrl || post.kind === "text")
          ? {
              text: cachedTranslation.text,
              audio_url: translatedAudioUrl,
              language: cachedTranslation.language,
              speech_pace: cachedTranslation.speech_pace,
              cached: true,
            }
          : null,
    };

    const existingGroup = groupMap.get(sender.id);
    if (existingGroup) {
      existingGroup.posts.push(hydratedPost);
    } else {
      groupMap.set(sender.id, { sender, posts: [hydratedPost] });
    }
  }

  return NextResponse.json({
    opened_at: latestOpenedAt,
    circle_id: circleId,
    groups: Array.from(groupMap.values()),
    circles: circlesSummary,
  });
}

/**
 * POST /api/recap
 * Demo action: "Open now" for circle creators.
 * Sets release_at = now() on all sealed shared recap posts in that circle so they
 * open together right away as the latest box.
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

  const circleId = typeof body.circle_id === "string" ? body.circle_id.trim() : "";
  if (!circleId || !isValidUuid(circleId)) {
    return NextResponse.json(
      { error: "Please provide a valid circle_id." },
      { status: 400 }
    );
  }

  const joined = await getJoinedCircle(circleId, auth.profile.id);
  if (!joined) {
    return NextResponse.json(
      { error: "You must be a joined member of this circle." },
      { status: 403 }
    );
  }

  if (joined.circle.type === "direct") {
    return NextResponse.json(
      { error: "Pitaara weekly boxes are only available for groups, not direct chats." },
      { status: 400 }
    );
  }

  if (joined.circle.created_by !== auth.profile.id) {
    return NextResponse.json(
      { error: "Only the circle creator can open the weekly box early." },
      { status: 403 }
    );
  }

  const admin = createAdminClient();
  const openedAt = new Date().toISOString();

  const { data: waiting, error: lookupError } = await admin
    .from("posts")
    .select("id")
    .eq("circle_id", circleId)
    .eq("delivery", "recap")
    .eq("status", "shared")
    .gt("release_at", openedAt);

  if (lookupError) {
    console.error("POST /api/recap lookup error:", lookupError.message);
    return NextResponse.json(
      { error: "Could not check waiting recap moments." },
      { status: 500 }
    );
  }

  const idsToOpen = (waiting ?? []).map((row) => row.id as string);
  if (idsToOpen.length === 0) {
    return NextResponse.json({
      ok: true,
      opened_count: 0,
      opened_at: null,
      message: "No sealed recap moments are waiting to open in this circle.",
    });
  }

  const { error: updateError } = await admin
    .from("posts")
    .update({ release_at: openedAt })
    .in("id", idsToOpen);

  if (updateError) {
    console.error("POST /api/recap open error:", updateError.message);
    return NextResponse.json(
      { error: "Could not open the weekly box right now." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    opened_count: idsToOpen.length,
    opened_at: openedAt,
    message: `Opened ${idsToOpen.length} moment${idsToOpen.length === 1 ? "" : "s"}!`,
  });
}
