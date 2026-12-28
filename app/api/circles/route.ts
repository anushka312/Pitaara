import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/server";
import {
  DEFAULT_RECAP_DAY,
  DEFAULT_RECAP_TIME,
  DEFAULT_TIMEZONE,
  getNextReleaseAt,
  isCircleType,
  isRecapDay,
  isValidTimeZone,
  normalizeRecapTime,
} from "@/lib/circles";
import { createSignedMediaUrls } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Circle, RecapDay } from "@/lib/types";
import { USERNAME_PATTERN, isValidUuid } from "@/lib/validation";

const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // skips confusing 0/O/1/I

function generateInviteCode(length = 8): string {
  const bytes = randomBytes(length);
  let code = "";
  for (let i = 0; i < length; i += 1) {
    code += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
  }
  return code;
}

interface CircleMemberSummary {
  user_id: string;
  username: string;
  name: string;
  phone: string | null;
  language: string;
  style?: string;
  gender?: string | null;
  photo_path: string | null;
  photo_url: string | null;
  role: string;
  status: "invited" | "joined";
  joined_at: string | null;
}

async function hydrateCirclesForUser(userId: string, origin?: string) {
  const admin = createAdminClient();

  const { data: myMemberships, error: membershipError } = await admin
    .from("circle_members")
    .select("circle_id, role, status, joined_at")
    .eq("user_id", userId);

  if (membershipError) {
    throw new Error(membershipError.message);
  }

  if (!myMemberships || myMemberships.length === 0) {
    return [];
  }

  const circleIds = myMemberships.map((m) => m.circle_id as string);
  const myMembershipMap = new Map(
    myMemberships.map((m) => [m.circle_id as string, m])
  );

  const { data: circles, error: circlesError } = await admin
    .from("circles")
    .select("id, name, type, invite_code, created_by, recap_day, recap_time, timezone")
    .in("id", circleIds);

  if (circlesError) {
    throw new Error(circlesError.message);
  }

  const { data: allMembers, error: allMembersError } = await admin
    .from("circle_members")
    .select("circle_id, user_id, role, status, joined_at")
    .in("circle_id", circleIds);

  if (allMembersError) {
    throw new Error(allMembersError.message);
  }

  const memberUserIds = Array.from(
    new Set((allMembers ?? []).map((m) => m.user_id as string))
  );

  const { data: memberProfiles, error: profilesError } = await admin
    .from("users")
    .select("id, username, name, phone, language, style, gender, photo_path")
    .in("id", memberUserIds);

  if (profilesError) {
    throw new Error(profilesError.message);
  }

  const signedPhotos = await createSignedMediaUrls(
    (memberProfiles ?? []).map((p) => (p.photo_path as string | null) ?? null)
  );

  const profileMap = new Map(
    (memberProfiles ?? []).map((p) => [p.id as string, p])
  );

  const membersByCircle = new Map<string, CircleMemberSummary[]>();
  for (const row of allMembers ?? []) {
    const profile = profileMap.get(row.user_id as string);
    if (!profile) continue;
    const photoPath = (profile.photo_path as string | null) ?? null;
    const list = membersByCircle.get(row.circle_id as string) ?? [];
    list.push({
      user_id: row.user_id as string,
      username: profile.username as string,
      name: profile.name as string,
      phone: (profile.phone as string | null) ?? null,
      language: (profile.language as string) || "en-IN",
      style: (profile.style as string) || "simple",
      gender: (profile.gender as string | null) ?? null,
      photo_path: photoPath,
      photo_url: photoPath ? signedPhotos.get(photoPath) ?? null : null,
      role: row.role as string,
      status: row.status as "invited" | "joined",
      joined_at: (row.joined_at as string | null) ?? null,
    });
    membersByCircle.set(row.circle_id as string, list);
  }

  return (circles ?? []).map((circle) => {
    const mine = myMembershipMap.get(circle.id as string);
    const members = membersByCircle.get(circle.id as string) ?? [];
    return {
      ...(circle as Circle),
      invite_url: origin ? `${origin}/join/${circle.invite_code}` : `/join/${circle.invite_code}`,
      my_role: (mine?.role as string) ?? "member",
      my_status: (mine?.status as "invited" | "joined") ?? "invited",
      is_creator: circle.created_by === userId,
      members,
    };
  });
}

async function findExistingDirectCircle(userIdA: string, userIdB: string) {
  const admin = createAdminClient();

  const { data: aRows } = await admin
    .from("circle_members")
    .select("circle_id")
    .eq("user_id", userIdA);

  const aIds = (aRows ?? []).map((r) => r.circle_id as string);
  if (aIds.length === 0) return null;

  const { data: bRows } = await admin
    .from("circle_members")
    .select("circle_id")
    .eq("user_id", userIdB)
    .in("circle_id", aIds);

  const sharedIds = (bRows ?? []).map((r) => r.circle_id as string);
  if (sharedIds.length === 0) return null;

  const { data: existing } = await admin
    .from("circles")
    .select("id, name, type, invite_code, created_by, recap_day, recap_time, timezone")
    .eq("type", "direct")
    .in("id", sharedIds)
    .limit(1)
    .maybeSingle();

  return (existing as Circle | null) ?? null;
}

function parseRecapInput(body: Record<string, unknown>, partial = false) {
  const result: {
    recap_day?: RecapDay;
    recap_time?: string;
    timezone?: string;
    error?: string;
  } = {};

  if ("recap_day" in body && body.recap_day !== undefined && body.recap_day !== "") {
    if (!isRecapDay(body.recap_day)) {
      return {
        error:
          "recap_day must be sunday, monday, tuesday, wednesday, thursday, friday, or saturday.",
      };
    }
    result.recap_day = body.recap_day.toLowerCase() as RecapDay;
  } else if (!partial) {
    result.recap_day = DEFAULT_RECAP_DAY;
  }

  if ("recap_time" in body && body.recap_time !== undefined && body.recap_time !== "") {
    const normalized = normalizeRecapTime(body.recap_time);
    if (!normalized) {
      return { error: "recap_time must be in 24-hour HH:MM format (for example 18:00)." };
    }
    result.recap_time = normalized;
  } else if (!partial) {
    result.recap_time = DEFAULT_RECAP_TIME;
  }

  if ("timezone" in body && body.timezone !== undefined && body.timezone !== "") {
    if (!isValidTimeZone(body.timezone)) {
      return {
        error: "Please enter a valid timezone name (for example Asia/Kolkata).",
      };
    }
    result.timezone = body.timezone.trim();
  } else if (!partial) {
    result.timezone = DEFAULT_TIMEZONE;
  }

  return result;
}

/**
 * GET /api/circles — returns all circles and direct chats the user belongs to (or is invited to).
 */
export async function GET(request: Request) {
  const auth = await requireApiProfile();
  if (!auth.ok) return auth.response;

  try {
    const { origin } = new URL(request.url);
    const circles = await hydrateCirclesForUser(auth.profile.id, origin);
    return NextResponse.json({ circles });
  } catch (err) {
    console.error("GET /api/circles error:", err);
    return NextResponse.json(
      { error: "Could not load your circles right now." },
      { status: 500 }
    );
  }
}

/**
 * POST /api/circles — create a direct, family, or friends circle.
 * - Direct chats require a friend's username; only one direct circle exists per pair.
 * - Family and friends circles require a name and optionally accept member usernames.
 * - The creator sets recap_day, recap_time, and timezone (defaults: Sunday, 18:00, Asia/Kolkata).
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

  if (!isCircleType(body.type)) {
    return NextResponse.json(
      { error: 'Circle type must be "direct", "family", or "friends".' },
      { status: 400 }
    );
  }

  const circleType = body.type;
  const recap = parseRecapInput(body, false);
  if (recap.error) {
    return NextResponse.json({ error: recap.error }, { status: 400 });
  }

  const admin = createAdminClient();

  // Direct chat between two people (no family required; unique per pair)
  if (circleType === "direct") {
    const rawUsername =
      typeof body.username === "string"
        ? body.username.trim().toLowerCase().replace(/^@/, "")
        : "";
    if (!USERNAME_PATTERN.test(rawUsername)) {
      return NextResponse.json(
        { error: "Please enter a valid friend username (3–30 lowercase letters, numbers, or _)." },
        { status: 400 }
      );
    }

    if (rawUsername === auth.profile.username.toLowerCase()) {
      return NextResponse.json(
        { error: "You cannot start a direct chat with yourself." },
        { status: 400 }
      );
    }

    const escapedUsername = rawUsername.replace(/[\\%_]/g, "\\$&");
    const { data: friend, error: friendError } = await admin
      .from("users")
      .select("id, username, name")
      .ilike("username", escapedUsername)
      .limit(1)
      .maybeSingle();

    if (friendError) {
      console.error("POST /api/circles friend lookup error:", friendError.message);
      return NextResponse.json(
        { error: "Could not look up that username right now." },
        { status: 500 }
      );
    }

    if (!friend) {
      return NextResponse.json(
        { error: `No account found with username "@${rawUsername}".` },
        { status: 404 }
      );
    }

    const existingDirect = await findExistingDirectCircle(
      auth.profile.id,
      friend.id as string
    );

    if (existingDirect) {
      return NextResponse.json({ circle: existingDirect, existing: true });
    }

    // Create new direct circle (with collision retry for invite_code)
    let createdCircle: Circle | null = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const { data, error } = await admin
        .from("circles")
        .insert({
          name: null,
          type: "direct",
          invite_code: generateInviteCode(),
          created_by: auth.profile.id,
          recap_day: recap.recap_day,
          recap_time: recap.recap_time,
          timezone: recap.timezone,
        })
        .select("id, name, type, invite_code, created_by, recap_day, recap_time, timezone")
        .single();

      if (!error && data) {
        createdCircle = data as Circle;
        break;
      }
      if (error?.code !== "23505") {
        console.error("POST /api/circles direct insert error:", error?.message);
        return NextResponse.json(
          { error: "Could not create the direct chat. Please try again." },
          { status: 500 }
        );
      }
    }

    if (!createdCircle) {
      return NextResponse.json(
        { error: "Could not generate a unique invite code. Please try again." },
        { status: 500 }
      );
    }

    const nowIso = new Date().toISOString();
    const { error: membersError } = await admin.from("circle_members").insert([
      {
        circle_id: createdCircle.id,
        user_id: auth.profile.id,
        role: "creator",
        status: "joined",
        joined_at: nowIso,
      },
      {
        circle_id: createdCircle.id,
        user_id: friend.id as string,
        role: "member",
        status: "invited",
        joined_at: null,
      },
    ]);

    if (membersError) {
      console.error("POST /api/circles direct members error:", membersError.message);
      await admin.from("circles").delete().eq("id", createdCircle.id);
      return NextResponse.json(
        { error: "Could not add members to the direct chat." },
        { status: 500 }
      );
    }

    return NextResponse.json({ circle: createdCircle, existing: false }, { status: 201 });
  }

  // Family or Friends circle
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (name.length < 1 || name.length > 60) {
    return NextResponse.json(
      { error: "Please give your circle a name (1–60 characters)." },
      { status: 400 }
    );
  }

  const inviteUsernames: string[] = [];
  if (Array.isArray(body.usernames)) {
    for (const item of body.usernames) {
      if (typeof item !== "string") continue;
      const cleaned = item.trim().toLowerCase();
      if (!cleaned || cleaned === auth.profile.username.toLowerCase()) continue;
      if (!USERNAME_PATTERN.test(cleaned)) {
        return NextResponse.json(
          { error: `Invalid username "${cleaned}".` },
          { status: 400 }
        );
      }
      if (!inviteUsernames.includes(cleaned)) {
        inviteUsernames.push(cleaned);
      }
    }
  }

  if (inviteUsernames.length > 25) {
    return NextResponse.json(
      { error: "You can invite up to 25 people at a time." },
      { status: 400 }
    );
  }

  let matchedFriends: Array<{ id: string; username: string }> = [];
  let missingUsernames: string[] = [];

  if (inviteUsernames.length > 0) {
    const { data: found, error: lookupError } = await admin
      .from("users")
      .select("id, username")
      .in("username", inviteUsernames);

    if (lookupError) {
      console.error("POST /api/circles username lookup error:", lookupError.message);
      return NextResponse.json(
        { error: "Could not verify invited usernames." },
        { status: 500 }
      );
    }

    matchedFriends = (found ?? []) as Array<{ id: string; username: string }>;
    const foundSet = new Set(matchedFriends.map((f) => f.username.toLowerCase()));
    missingUsernames = inviteUsernames.filter((u) => !foundSet.has(u));
  }

  let createdCircle: Circle | null = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { data, error } = await admin
      .from("circles")
      .insert({
        name,
        type: circleType,
        invite_code: generateInviteCode(),
        created_by: auth.profile.id,
        recap_day: recap.recap_day,
        recap_time: recap.recap_time,
        timezone: recap.timezone,
      })
      .select("id, name, type, invite_code, created_by, recap_day, recap_time, timezone")
      .single();

    if (!error && data) {
      createdCircle = data as Circle;
      break;
    }
    if (error?.code !== "23505") {
      console.error("POST /api/circles insert error:", error?.message);
      return NextResponse.json(
        { error: "Could not create the circle. Please try again." },
        { status: 500 }
      );
    }
  }

  if (!createdCircle) {
    return NextResponse.json(
      { error: "Could not generate a unique invite code. Please try again." },
      { status: 500 }
    );
  }

  const nowIso = new Date().toISOString();
  const membershipRows = [
    {
      circle_id: createdCircle.id,
      user_id: auth.profile.id,
      role: "creator",
      status: "joined",
      joined_at: nowIso,
    },
    ...matchedFriends.map((friend) => ({
      circle_id: createdCircle.id,
      user_id: friend.id,
      role: "member",
      status: "invited",
      joined_at: null,
    })),
  ];

  const { error: membersError } = await admin
    .from("circle_members")
    .insert(membershipRows);

  if (membersError) {
    console.error("POST /api/circles members error:", membersError.message);
    await admin.from("circles").delete().eq("id", createdCircle.id);
    return NextResponse.json(
      { error: "Could not add members to the circle." },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      circle: createdCircle,
      invited_usernames: matchedFriends.map((f) => f.username),
      missing_usernames: missingUsernames,
    },
    { status: 201 }
  );
}

/**
 * PATCH /api/circles — creator updates circle name and/or weekly recap schedule.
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

  const circleId = typeof body.circle_id === "string" ? body.circle_id.trim() : "";
  if (!circleId || !isValidUuid(circleId)) {
    return NextResponse.json(
      { error: "Please provide a valid circle_id." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: circle, error: lookupError } = await admin
    .from("circles")
    .select("id, type, created_by")
    .eq("id", circleId)
    .maybeSingle();

  if (lookupError || !circle) {
    return NextResponse.json({ error: "Circle not found." }, { status: 404 });
  }

  if (circle.created_by !== auth.profile.id) {
    return NextResponse.json(
      { error: "Only the circle creator can change its name or recap schedule." },
      { status: 403 }
    );
  }

  const updates: Record<string, unknown> = {};

  if ("name" in body && circle.type !== "direct") {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (name.length < 1 || name.length > 60) {
      return NextResponse.json(
        { error: "Circle name must be between 1 and 60 characters." },
        { status: 400 }
      );
    }
    updates.name = name;
  }

  const recap = parseRecapInput(body, true);
  if (recap.error) {
    return NextResponse.json({ error: recap.error }, { status: 400 });
  }
  if (recap.recap_day) updates.recap_day = recap.recap_day;
  if (recap.recap_time) updates.recap_time = recap.recap_time;
  if (recap.timezone) updates.timezone = recap.timezone;

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: "No valid fields provided to update." },
      { status: 400 }
    );
  }

  const { data: updated, error: updateError } = await admin
    .from("circles")
    .update(updates)
    .eq("id", circleId)
    .select("id, name, type, invite_code, created_by, recap_day, recap_time, timezone")
    .single();

  if (updateError) {
    console.error("PATCH /api/circles error:", updateError.message);
    return NextResponse.json(
      { error: "Could not update the circle right now." },
      { status: 500 }
    );
  }

  const scheduleChanged = Boolean(recap.recap_day || recap.recap_time || recap.timezone);
  let movedSealedCount = 0;
  let newReleaseAt: string | null = null;

  if (scheduleChanged && circle.type !== "direct") {
    newReleaseAt = getNextReleaseAt({
      recapDay: updated.recap_day as RecapDay,
      recapTime: updated.recap_time as string,
      timezone: updated.timezone as string,
    });
    const nowIso = new Date().toISOString();
    const { data: movedRows, error: moveError } = await admin
      .from("posts")
      .update({ release_at: newReleaseAt })
      .eq("circle_id", circleId)
      .eq("delivery", "recap")
      .eq("status", "shared")
      .gt("release_at", nowIso)
      .select("id");

    if (moveError) {
      console.error("PATCH /api/circles move sealed posts error:", moveError.message);
    } else {
      movedSealedCount = (movedRows ?? []).length;
    }
  }

  return NextResponse.json({
    circle: updated,
    moved_sealed_count: movedSealedCount,
    next_release_at: newReleaseAt,
  });
}
