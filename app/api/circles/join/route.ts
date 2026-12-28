import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Circle } from "@/lib/types";
import { USERNAME_PATTERN, isValidUuid } from "@/lib/validation";

/**
 * POST /api/circles/join
 * Supports three flows:
 * 1. Join by invite_code (from /join/[code] or manual code entry).
 * 2. Accept an existing pending invite by circle_id.
 * 3. Creator invites a friend by username into an existing family/friends circle
 *    ({ circle_id, username }).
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

  const admin = createAdminClient();
  const inviteCode =
    typeof body.invite_code === "string"
      ? body.invite_code.trim().toUpperCase()
      : "";
  const circleId =
    typeof body.circle_id === "string" ? body.circle_id.trim() : "";
  if (circleId && !isValidUuid(circleId)) {
    return NextResponse.json(
      { error: "Invalid circle_id." },
      { status: 400 }
    );
  }
  const inviteUsername =
    typeof body.username === "string"
      ? body.username.trim().toLowerCase().replace(/^@/, "")
      : "";

  // Case 3: Existing member/creator invites another user by username into a family/friends circle
  if (circleId && inviteUsername) {
    if (!USERNAME_PATTERN.test(inviteUsername)) {
      return NextResponse.json(
        { error: "Please enter a valid username (3–30 lowercase letters, numbers, or _)." },
        { status: 400 }
      );
    }

    const { data: circle } = await admin
      .from("circles")
      .select("id, type, name, invite_code, created_by, recap_day, recap_time, timezone")
      .eq("id", circleId)
      .maybeSingle();

    if (!circle) {
      return NextResponse.json({ error: "Circle not found." }, { status: 404 });
    }

    if (circle.type === "direct") {
      return NextResponse.json(
        { error: "Direct chats are limited to two people." },
        { status: 400 }
      );
    }

    // Verify caller is a joined member of this circle
    const { data: callerMembership } = await admin
      .from("circle_members")
      .select("status")
      .eq("circle_id", circleId)
      .eq("user_id", auth.profile.id)
      .maybeSingle();

    if (!callerMembership || callerMembership.status !== "joined") {
      return NextResponse.json(
        { error: "You must be a member of this circle to invite someone." },
        { status: 403 }
      );
    }

    const { data: targetUser } = await admin
      .from("users")
      .select("id, username, name")
      .ilike("username", inviteUsername.replace(/[\\%_]/g, "\\$&"))
      .limit(1)
      .maybeSingle();

    if (!targetUser) {
      return NextResponse.json(
        { error: `No account found with username "@${inviteUsername}".` },
        { status: 404 }
      );
    }

    const { data: existingMember } = await admin
      .from("circle_members")
      .select("status")
      .eq("circle_id", circleId)
      .eq("user_id", targetUser.id as string)
      .maybeSingle();

    if (existingMember) {
      return NextResponse.json({
        circle,
        invited: targetUser.username,
        status: existingMember.status,
        already_member: true,
      });
    }

    const { error: insertError } = await admin.from("circle_members").insert({
      circle_id: circleId,
      user_id: targetUser.id as string,
      role: "member",
      status: "invited",
      joined_at: null,
    });

    if (insertError) {
      console.error("POST /api/circles/join invite error:", insertError.message);
      return NextResponse.json(
        { error: "Could not send the invite right now." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        circle,
        invited: targetUser.username,
        status: "invited",
      },
      { status: 201 }
    );
  }

  // Case 1 & 2: Logged-in user joins a circle by invite_code or accepts an invite by circle_id
  if (!inviteCode && !circleId) {
    return NextResponse.json(
      { error: "Please provide an invite_code or circle_id." },
      { status: 400 }
    );
  }

  let circleQuery = admin
    .from("circles")
    .select("id, name, type, invite_code, created_by, recap_day, recap_time, timezone");

  if (inviteCode) {
    circleQuery = circleQuery.eq("invite_code", inviteCode);
  } else {
    circleQuery = circleQuery.eq("id", circleId);
  }

  const { data: circle, error: circleError } = await circleQuery.maybeSingle();
  if (circleError || !circle) {
    return NextResponse.json(
      { error: "That invite code was not found. Please check it and try again." },
      { status: 404 }
    );
  }

  const { data: existingMembers } = await admin
    .from("circle_members")
    .select("user_id, status")
    .eq("circle_id", circle.id as string);

  const myRow = (existingMembers ?? []).find(
    (m) => m.user_id === auth.profile.id
  );

  // If joining by circle_id without an invite_code, user must already be invited
  if (!inviteCode && !myRow) {
    return NextResponse.json(
      { error: "You need an invite code to join this circle." },
      { status: 403 }
    );
  }

  if (myRow?.status === "joined") {
    return NextResponse.json({
      circle: circle as Circle,
      status: "joined",
      already_joined: true,
    });
  }

  // Direct chats can only ever have 2 members
  if (
    circle.type === "direct" &&
    !myRow &&
    (existingMembers ?? []).length >= 2
  ) {
    return NextResponse.json(
      { error: "This direct chat already has two people." },
      { status: 403 }
    );
  }

  const nowIso = new Date().toISOString();

  if (myRow) {
    const { error: updateError } = await admin
      .from("circle_members")
      .update({ status: "joined", joined_at: nowIso })
      .eq("circle_id", circle.id as string)
      .eq("user_id", auth.profile.id);

    if (updateError) {
      console.error("POST /api/circles/join accept error:", updateError.message);
      return NextResponse.json(
        { error: "Could not join the circle right now." },
        { status: 500 }
      );
    }
  } else {
    const { error: insertError } = await admin.from("circle_members").insert({
      circle_id: circle.id as string,
      user_id: auth.profile.id,
      role: "member",
      status: "joined",
      joined_at: nowIso,
    });

    if (insertError) {
      console.error("POST /api/circles/join insert error:", insertError.message);
      return NextResponse.json(
        { error: "Could not join the circle right now." },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({
    circle: circle as Circle,
    status: "joined",
  });
}
