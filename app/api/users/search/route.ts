import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/server";
import { createSignedMediaUrls } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

/**
 * GET /api/users/search?q=<query>
 * Searches Pitaara users by username or display name (case-insensitive substring).
 * Returns only safe public profile fields (never email, phone, or auth_id).
 */
export async function GET(request: Request) {
  const auth = await requireApiProfile();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const rawQuery = (searchParams.get("q") ?? "").trim().replace(/^@/, "");
  if (rawQuery.length < 2) {
    return NextResponse.json({ users: [] });
  }

  const normalized = rawQuery.slice(0, 40).toLowerCase();
  const pattern = `%${escapeLikePattern(normalized)}%`;

  try {
    const admin = createAdminClient();
    const [byUsername, byName] = await Promise.all([
      admin
        .from("users")
        .select("id, username, name, photo_path")
        .neq("id", auth.profile.id)
        .ilike("username", pattern)
        .limit(10),
      admin
        .from("users")
        .select("id, username, name, photo_path")
        .neq("id", auth.profile.id)
        .ilike("name", pattern)
        .limit(10),
    ]);

    if (byUsername.error || byName.error) {
      const msg = byUsername.error?.message || byName.error?.message || "Unknown error";
      console.error("GET /api/users/search error:", msg);
      return NextResponse.json(
        { error: "Could not search users right now." },
        { status: 500 }
      );
    }

    const merged = new Map<
      string,
      { id: string; username: string; name: string; photo_path: string | null }
    >();
    for (const row of [...(byUsername.data ?? []), ...(byName.data ?? [])]) {
      const id = row.id as string;
      if (!merged.has(id)) {
        merged.set(id, {
          id,
          username: row.username as string,
          name: row.name as string,
          photo_path: (row.photo_path as string | null) ?? null,
        });
      }
    }

    const ranked = Array.from(merged.values())
      .sort((a, b) => {
        const aExact = a.username.toLowerCase() === normalized ? 0 : 1;
        const bExact = b.username.toLowerCase() === normalized ? 0 : 1;
        if (aExact !== bExact) return aExact - bExact;
        const aPrefix = a.username.toLowerCase().startsWith(normalized) ? 0 : 1;
        const bPrefix = b.username.toLowerCase().startsWith(normalized) ? 0 : 1;
        if (aPrefix !== bPrefix) return aPrefix - bPrefix;
        return a.username.localeCompare(b.username);
      })
      .slice(0, 10);

    const signedPhotos = await createSignedMediaUrls(ranked.map((u) => u.photo_path));

    return NextResponse.json({
      users: ranked.map((u) => ({
        id: u.id,
        username: u.username,
        name: u.name,
        photo_url: u.photo_path ? signedPhotos.get(u.photo_path) ?? null : null,
      })),
    });
  } catch (err) {
    console.error("GET /api/users/search unexpected error:", err);
    return NextResponse.json(
      { error: "Could not search users right now." },
      { status: 500 }
    );
  }
}
