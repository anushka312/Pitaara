import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/server";
import { createSignedMediaUrl } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID_PATTERN } from "@/lib/validation";

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

/**
 * GET /api/users/[username]
 * Returns a person's profile card data for the Profile sheet / page:
 * - Basic public info (id, username, name, language, signed photo_url)
 * - phone (only when self or sharing at least one circle)
 * - direct_circle_id (if a 1-on-1 chat already exists)
 * - common_groups (shared family/friends circles)
 * - saved_count (how many moments from this person the viewer saved)
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ username: string }> }
) {
  const auth = await requireApiProfile();
  if (!auth.ok) return auth.response;

  const { username: rawParam } = await context.params;
  const cleaned = decodeURIComponent(rawParam).trim().replace(/^@/, "");
  if (!cleaned) {
    return NextResponse.json({ error: "Missing username." }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const userQuery = UUID_PATTERN.test(cleaned)
      ? admin
          .from("users")
          .select("id, username, name, language, phone, photo_path")
          .eq("id", cleaned)
          .maybeSingle()
      : admin
          .from("users")
          .select("id, username, name, language, phone, photo_path")
          .ilike("username", escapeLikePattern(cleaned.toLowerCase()))
          .limit(1)
          .maybeSingle();

    const { data: target, error: targetError } = await userQuery;
    if (targetError) {
      console.error("GET /api/users/[username] error:", targetError.message);
      return NextResponse.json(
        { error: "Could not load this profile right now." },
        { status: 500 }
      );
    }

    if (!target) {
      return NextResponse.json({ error: "Profile not found." }, { status: 404 });
    }

    const isSelf = target.id === auth.profile.id;
    let directCircleId: string | null = null;
    const commonGroups: Array<{ id: string; name: string; type: string }> = [];
    let sharesAnyCircle = isSelf;

    if (!isSelf) {
      const [{ data: myRows }, { data: theirRows }] = await Promise.all([
        admin
          .from("circle_members")
          .select("circle_id, status")
          .eq("user_id", auth.profile.id),
        admin
          .from("circle_members")
          .select("circle_id, status")
          .eq("user_id", target.id as string),
      ]);

      const myCircleIds = new Set((myRows ?? []).map((r) => r.circle_id as string));
      const sharedIds = (theirRows ?? [])
        .map((r) => r.circle_id as string)
        .filter((id) => myCircleIds.has(id));

      if (sharedIds.length > 0) {
        sharesAnyCircle = true;
        const { data: sharedCircles } = await admin
          .from("circles")
          .select("id, name, type")
          .in("id", sharedIds);

        for (const circle of sharedCircles ?? []) {
          if (circle.type === "direct") {
            directCircleId = circle.id as string;
          } else {
            commonGroups.push({
              id: circle.id as string,
              name: (circle.name as string) || (circle.type as string),
              type: circle.type as string,
            });
          }
        }
      }
    }

    // Count moments from this person that the signed-in user has saved.
    let savedCount = 0;
    const { data: mySaves } = await admin
      .from("saves")
      .select("post_id")
      .eq("user_id", auth.profile.id);
    if (mySaves && mySaves.length > 0) {
      const savedPostIds = mySaves.map((s) => s.post_id as string);
      const { count } = await admin
        .from("posts")
        .select("id", { count: "exact", head: true })
        .in("id", savedPostIds)
        .eq("sender_id", target.id as string);
      savedCount = count ?? 0;
    }

    const photoUrl = await createSignedMediaUrl(
      (target.photo_path as string | null) ?? null
    );

    return NextResponse.json({
      profile: {
        id: target.id as string,
        username: target.username as string,
        name: target.name as string,
        language: (target.language as string) || "en-IN",
        phone: sharesAnyCircle ? ((target.phone as string | null) ?? null) : null,
        photo_url: photoUrl,
        is_self: isSelf,
        direct_circle_id: directCircleId,
        common_groups: commonGroups,
        saved_count: savedCount,
      },
    });
  } catch (err) {
    console.error("GET /api/users/[username] unexpected error:", err);
    return NextResponse.json(
      { error: "Could not load this profile right now." },
      { status: 500 }
    );
  }
}
