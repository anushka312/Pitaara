import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/server";
import { getNextReleaseAt } from "@/lib/circles";
import { getJoinedCircle } from "@/lib/circles-server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isValidUuid } from "@/lib/validation";

/**
 * POST /api/posts/[id]/share
 * Shares a draft post with its circle. Only the sender can share their own draft.
 * - For delivery = "now": release_at stays null (visible immediately).
 * - For delivery = "recap": sets release_at to the circle's next recap day/time
 *   in its timezone (hidden from everyone else until then, with no cron job).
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

  return NextResponse.json({
    post: shared,
    scheduled_for: releaseAt,
  });
}
