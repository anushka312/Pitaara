import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeftIcon } from "@/components/Icons";
import {
  ProfileCardContent,
  type ProfileSheetData,
} from "@/components/profile/ProfileSheet";
import { requirePageProfile } from "@/lib/auth/server";
import { createSignedMediaUrl } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID_PATTERN } from "@/lib/validation";

export const metadata: Metadata = {
  title: "Profile",
};

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export default async function UserProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { profile: viewer } = await requirePageProfile();
  const { username: rawParam } = await params;
  const cleaned = decodeURIComponent(rawParam).trim().replace(/^@/, "");
  if (!cleaned) notFound();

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

  const { data: target } = await userQuery;
  if (!target) notFound();

  const isSelf = target.id === viewer.id;
  let directCircleId: string | null = null;
  const commonGroups: Array<{ id: string; name: string; type: string }> = [];
  let sharesAnyCircle = isSelf;

  if (!isSelf) {
    const [{ data: myRows }, { data: theirRows }] = await Promise.all([
      admin.from("circle_members").select("circle_id").eq("user_id", viewer.id),
      admin
        .from("circle_members")
        .select("circle_id")
        .eq("user_id", target.id as string),
    ]);

    const mySet = new Set((myRows ?? []).map((r) => r.circle_id as string));
    const sharedIds = (theirRows ?? [])
      .map((r) => r.circle_id as string)
      .filter((id) => mySet.has(id));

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

  let savedCount = 0;
  const { data: mySaves } = await admin
    .from("saves")
    .select("post_id")
    .eq("user_id", viewer.id);
  if (mySaves && mySaves.length > 0) {
    const { count } = await admin
      .from("posts")
      .select("id", { count: "exact", head: true })
      .in(
        "id",
        mySaves.map((s) => s.post_id as string)
      )
      .eq("sender_id", target.id as string);
    savedCount = count ?? 0;
  }

  const photoUrl = await createSignedMediaUrl(
    (target.photo_path as string | null) ?? null
  );

  const profileData: ProfileSheetData = {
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
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-[72px] flex-none items-center gap-3">
        <Link
          href="/people"
          aria-label="Back"
          className="flex h-[44px] w-[44px] flex-none items-center justify-center rounded-full border border-[#F1E6D6] bg-white text-[#1F1A1D]"
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </Link>
        <h1 className="m-0 flex-1 text-[18px] font-extrabold text-[#1F1A1D]">
          Profile
        </h1>
      </header>

      <main className="flex flex-1 flex-col justify-end -mx-5">
        <ProfileCardContent profile={profileData} showCloseButton={false} />
      </main>
    </div>
  );
}
