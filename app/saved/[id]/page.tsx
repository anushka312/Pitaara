import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BigButton } from "@/components/BigButton";
import { SavedMomentClient } from "@/components/posts/SavedMomentClient";
import { requirePageProfile } from "@/lib/auth/server";
import { isPostReleased } from "@/lib/circles-server";
import {
  isAllowedPipelineLanguage,
  mapStyleToMayuraMode,
  pickDefaultSpeaker,
} from "@/lib/sarvam";
import { createSignedMediaUrls } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Post } from "@/lib/types";
import { isValidUuid } from "@/lib/validation";

export const metadata: Metadata = {
  title: "Saved moment",
};

export default async function SavedMomentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { profile } = await requirePageProfile();
  const { id } = await params;

  if (!isValidUuid(id)) {
    notFound();
  }

  const admin = createAdminClient();
  const { data: saveRow } = await admin
    .from("saves")
    .select("post_id")
    .eq("user_id", profile.id)
    .eq("post_id", id)
    .maybeSingle();

  if (!saveRow) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-5 text-center">
        <p className="text-[15px] text-[#554D52]">This saved moment is no longer available.</p>
        <Link href="/saved" className="w-full max-w-[240px]">
          <BigButton variant="secondary">Back to Saved</BigButton>
        </Link>
      </div>
    );
  }

  const { data: postRow } = await admin
    .from("posts")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  const post = postRow as Post | null;
  if (!post) notFound();

  if (post.sender_id !== profile.id) {
    const { data: member } = await admin
      .from("circle_members")
      .select("status")
      .eq("circle_id", post.circle_id)
      .eq("user_id", profile.id)
      .eq("status", "joined")
      .maybeSingle();

    if (!member || post.status !== "shared" || !isPostReleased(post.release_at)) {
      notFound();
    }
  }

  const viewerLanguage = profile.language || "en-IN";
  const viewerStyle = mapStyleToMayuraMode(profile.style || "warm");

  const [{ data: senderRow }, { data: circleRow }, { data: translationRows }] =
    await Promise.all([
      admin
        .from("users")
        .select("id, name, username, phone, photo_path, gender, voice_id")
        .eq("id", post.sender_id)
        .maybeSingle(),
      admin
        .from("circles")
        .select("id, name, type")
        .eq("id", post.circle_id)
        .maybeSingle(),
      admin
        .from("translations")
        .select("language, style, speech_pace, text, audio_path")
        .eq("post_id", post.id)
        .eq("language", viewerLanguage),
    ]);

  let matchedTranslation: {
    text: string;
    audio_path: string | null;
    language: string;
    speech_pace: number;
  } | null = null;

  const expectedSpeaker = isAllowedPipelineLanguage(viewerLanguage)
    ? pickDefaultSpeaker(
        viewerLanguage,
        (senderRow?.voice_id as string | null) ?? undefined,
        (senderRow?.gender as string | null) ?? null
      )
    : null;
  const speakerTag = expectedSpeaker
    ? `_${expectedSpeaker.toLowerCase().replace(/[^a-z0-9_-]/g, "_")}`
    : null;

  for (const row of translationRows ?? []) {
    const text = (row.text as string | null) ?? "";
    const audioPath = (row.audio_path as string | null) ?? null;
    if (!text.trim()) continue;
    if (audioPath && post.kind === "voice" && speakerTag && !audioPath.includes(speakerTag)) {
      continue;
    }
    const candidate = {
      text,
      audio_path: audioPath,
      language: (row.language as string) || viewerLanguage,
      speech_pace: Number(row.speech_pace ?? 1.0),
    };
    const rowStyle = (row.style as string) || "";
    if (!matchedTranslation) {
      matchedTranslation = candidate;
      continue;
    }
    const prevHasAudio = Boolean(matchedTranslation.audio_path);
    const nextHasAudio = Boolean(candidate.audio_path);
    if ((!prevHasAudio && nextHasAudio) || (prevHasAudio === nextHasAudio && rowStyle === viewerStyle && candidate.speech_pace === 1.0)) {
      matchedTranslation = candidate;
    }
  }

  const signedMap = await createSignedMediaUrls([
    post.audio_path,
    post.photo_path,
    (senderRow?.photo_path as string | null) ?? null,
    matchedTranslation?.audio_path ?? null,
  ]);

  const senderPhotoPath = (senderRow?.photo_path as string | null) ?? null;

  return (
    <SavedMomentClient
      moment={{
        id: post.id,
        circle_id: post.circle_id,
        kind: post.kind,
        delivery: post.delivery,
        original_text: post.original_text,
        original_language: post.original_language,
        audio_url: post.audio_path ? signedMap.get(post.audio_path) ?? null : null,
        photo_url: post.photo_path ? signedMap.get(post.photo_path) ?? null : null,
        created_at: post.created_at,
        sender: senderRow
          ? {
              id: senderRow.id as string,
              name: senderRow.name as string,
              username: senderRow.username as string,
              phone: (senderRow.phone as string | null) ?? null,
              photo_url: senderPhotoPath ? signedMap.get(senderPhotoPath) ?? null : null,
            }
          : null,
        circle: circleRow
          ? {
              id: circleRow.id as string,
              name: (circleRow.name as string | null) ?? null,
              type: circleRow.type as string,
            }
          : null,
        translation: matchedTranslation
          ? {
              text: matchedTranslation.text,
              audio_url: matchedTranslation.audio_path
                ? signedMap.get(matchedTranslation.audio_path) ?? null
                : null,
              language: matchedTranslation.language,
              speech_pace: matchedTranslation.speech_pace,
              cached: true,
            }
          : null,
      }}
    />
  );
}
