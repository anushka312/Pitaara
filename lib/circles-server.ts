import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Circle } from "@/lib/types";

export async function getJoinedCircle(
  circleId: string,
  userId: string
): Promise<{ circle: Circle; role: string } | null> {
  const admin = createAdminClient();

  const { data: membership } = await admin
    .from("circle_members")
    .select("role, status")
    .eq("circle_id", circleId)
    .eq("user_id", userId)
    .maybeSingle();

  if (!membership || membership.status !== "joined") {
    return null;
  }

  const { data: circle } = await admin
    .from("circles")
    .select("id, name, type, invite_code, created_by, recap_day, recap_time, timezone")
    .eq("id", circleId)
    .maybeSingle();

  if (!circle) return null;

  return {
    circle: circle as Circle,
    role: (membership.role as string) ?? "member",
  };
}

export async function getJoinedCircleIds(userId: string): Promise<string[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("circle_members")
    .select("circle_id")
    .eq("user_id", userId)
    .eq("status", "joined");

  return (data ?? []).map((row) => row.circle_id as string);
}

export function isPostReleased(releaseAt: string | null | undefined): boolean {
  if (!releaseAt) return true;
  return new Date(releaseAt).getTime() <= Date.now();
}
