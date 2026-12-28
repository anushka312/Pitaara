import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BigButton } from "@/components/BigButton";
import { SavedMomentClient } from "@/components/posts/SavedMomentClient";
import { requirePageProfile } from "@/lib/auth/server";
import { isPostReleased } from "@/lib/circles-server";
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

  const [{ data: senderRow }, { data: circleRow }] = await Promise.all([
    admin
      .from("users")
      .select("id, name, username, phone, photo_path")
      .eq("id", post.sender_id)
      .maybeSingle(),
    admin
      .from("circles")
      .select("id, name, type")
      .eq("id", post.circle_id)
      .maybeSingle(),
  ]);

  const signedMap = await createSignedMediaUrls([
    post.audio_path,
    post.photo_path,
    (senderRow?.photo_path as string | null) ?? null,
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
      }}
    />
  );
}
