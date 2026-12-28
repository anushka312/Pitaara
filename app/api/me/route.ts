import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/server";
import { SUPPORTED_TTS_LANGUAGES } from "@/lib/sarvam";
import { createSignedMediaUrl, uploadPrivateFile } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  MAX_PHOTO_BYTES,
  USERNAME_PATTERN,
  getSafeImageExtension,
  isValidImageFile,
} from "@/lib/validation";

const ALLOWED_LANGUAGES = new Set<string>(SUPPORTED_TTS_LANGUAGES);

async function withSignedPhotoUrl<T extends { photo_path?: string | null }>(
  profile: T | null
): Promise<(T & { photo_url: string | null }) | null> {
  if (!profile) return null;
  const photoUrl = await createSignedMediaUrl(profile.photo_path ?? null);
  return {
    ...profile,
    photo_url: photoUrl,
  };
}

export async function GET() {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const { data: profile, error } = await auth.supabase
    .from("users")
    .select("*")
    .eq("auth_id", auth.user.id)
    .maybeSingle();

  if (error) {
    console.error("GET /api/me error:", error.message);
    return NextResponse.json(
      { error: "Could not load your profile right now." },
      { status: 500 }
    );
  }

  const provider =
    typeof auth.user.app_metadata?.provider === "string"
      ? auth.user.app_metadata.provider
      : "email";

  return NextResponse.json({
    auth_user: {
      id: auth.user.id,
      email: auth.user.email ?? null,
      provider,
    },
    profile: await withSignedPhotoUrl(profile),
    needs_onboarding: !profile,
  });
}

export async function PATCH(request: Request) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const contentType = request.headers.get("content-type") ?? "";
  let body: Record<string, unknown> = {};
  let photoFile: File | null = null;

  if (contentType.includes("multipart/form-data")) {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json(
        { error: "Could not read the uploaded form data." },
        { status: 400 }
      );
    }

    for (const field of [
      "username",
      "name",
      "age",
      "gender",
      "phone",
      "language",
      "style",
      "speech_pace",
      "voice_id",
      "remove_photo",
    ]) {
      if (formData.has(field)) {
        const val = formData.get(field);
        if (typeof val === "string") {
          body[field] = val;
        }
      }
    }

    const photoEntry = formData.get("photo");
    if (photoEntry instanceof File && photoEntry.size > 0) {
      photoFile = photoEntry;
    }
  } else {
    try {
      const parsed = await request.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return NextResponse.json({ error: "Expected a JSON object." }, { status: 400 });
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }
  }

  const { data: existing, error: lookupError } = await auth.supabase
    .from("users")
    .select("*")
    .eq("auth_id", auth.user.id)
    .maybeSingle();

  if (lookupError) {
    console.error("PATCH /api/me lookup error:", lookupError.message);
    return NextResponse.json(
      { error: "Could not check your profile right now." },
      { status: 500 }
    );
  }

  const updates: Record<string, unknown> = {};

  if ("username" in body) {
    const raw =
      typeof body.username === "string"
        ? body.username.trim().toLowerCase().replace(/^@/, "")
        : "";
    if (!USERNAME_PATTERN.test(raw)) {
      return NextResponse.json(
        {
          error:
            "Username must be 3–30 characters using only lowercase letters, numbers, and underscores.",
        },
        { status: 400 }
      );
    }

    try {
      const admin = createAdminClient();
      const { data: taken } = await admin
        .from("users")
        .select("id, auth_id")
        .ilike("username", raw.replace(/[\\%_]/g, "\\$&"))
        .limit(1)
        .maybeSingle();

      if (taken && taken.auth_id !== auth.user.id) {
        return NextResponse.json(
          { error: `Username "@${raw}" is already taken. Please try another one.` },
          { status: 409 }
        );
      }
    } catch {
      // Fall back to Postgres unique constraint (code 23505) if admin client isn't configured.
    }

    updates.username = raw;
  }

  if ("name" in body) {
    const raw = typeof body.name === "string" ? body.name.trim() : "";
    if (raw.length < 1 || raw.length > 80) {
      return NextResponse.json(
        { error: "Name must be between 1 and 80 characters." },
        { status: 400 }
      );
    }
    updates.name = raw;
  }

  if ("age" in body) {
    if (body.age === null || body.age === "") {
      updates.age = null;
    } else {
      const age = Number(body.age);
      if (!Number.isInteger(age) || age < 1 || age > 120) {
        return NextResponse.json(
          { error: "Age must be a whole number between 1 and 120." },
          { status: 400 }
        );
      }
      updates.age = age;
    }
  }

  if ("gender" in body) {
    if (body.gender === null || body.gender === "") {
      updates.gender = null;
    } else if (typeof body.gender === "string" && body.gender.trim().length <= 40) {
      updates.gender = body.gender.trim();
    } else {
      return NextResponse.json(
        { error: "Gender must be 40 characters or fewer." },
        { status: 400 }
      );
    }
  }

  if ("phone" in body) {
    if (body.phone === null || body.phone === "") {
      updates.phone = null;
    } else if (typeof body.phone === "string" && body.phone.trim().length <= 25) {
      updates.phone = body.phone.trim();
    } else {
      return NextResponse.json(
        { error: "Phone number must be 25 characters or fewer." },
        { status: 400 }
      );
    }
  }

  if ("language" in body) {
    const raw = typeof body.language === "string" ? body.language.trim() : "";
    if (!ALLOWED_LANGUAGES.has(raw)) {
      return NextResponse.json(
        {
          error: `Unsupported language "${raw}". Supported: ${Array.from(ALLOWED_LANGUAGES).join(", ")}.`,
        },
        { status: 400 }
      );
    }
    updates.language = raw;
  }

  if ("style" in body) {
    const raw = typeof body.style === "string" ? body.style.trim() : "";
    if (raw.length < 1 || raw.length > 40) {
      return NextResponse.json(
        { error: "Style must be between 1 and 40 characters." },
        { status: 400 }
      );
    }
    updates.style = raw;
  }

  if ("speech_pace" in body) {
    const pace = Number(body.speech_pace);
    if (!Number.isFinite(pace) || pace < 0.5 || pace > 2.0) {
      return NextResponse.json(
        { error: "Speech pace must be a number between 0.5 and 2.0." },
        { status: 400 }
      );
    }
    updates.speech_pace = Number(pace.toFixed(2));
  }

  if ("voice_id" in body) {
    if (body.voice_id === null || body.voice_id === "") {
      updates.voice_id = null;
    } else if (
      typeof body.voice_id === "string" &&
      /^[a-z0-9_]{2,64}$/.test(body.voice_id.trim().toLowerCase())
    ) {
      updates.voice_id = body.voice_id.trim().toLowerCase();
    } else {
      return NextResponse.json(
        { error: "voice_id must use lowercase letters, numbers, or underscores." },
        { status: 400 }
      );
    }
  }

  if (body.remove_photo === true || body.remove_photo === "true") {
    updates.photo_path = null;
  }

  let photoWarning: string | null = null;
  if (photoFile) {
    if (photoFile.size > MAX_PHOTO_BYTES) {
      return NextResponse.json(
        { error: "Profile photo is too large. Please keep images under 5 MB." },
        { status: 413 }
      );
    }
    if (!isValidImageFile(photoFile)) {
      return NextResponse.json(
        { error: "Unsupported photo format. Please upload JPG, PNG, WebP, or GIF." },
        { status: 400 }
      );
    }
    const ext = getSafeImageExtension(photoFile);
    const storagePath = `profiles/${auth.user.id}/${randomUUID()}.${ext}`;
    const buffer = Buffer.from(await photoFile.arrayBuffer());
    const contentType =
      photoFile.type && photoFile.type.startsWith("image/")
        ? photoFile.type
        : `image/${ext === "jpg" ? "jpeg" : ext}`;
    const uploaded = await uploadPrivateFile({
      path: storagePath,
      buffer,
      contentType,
    });
    if (uploaded.error) {
      photoWarning = `Profile saved, but photo upload failed: ${uploaded.error}. Make sure the private 'pitaara-media' bucket exists and SUPABASE_SERVICE_ROLE_KEY is set.`;
    } else {
      updates.photo_path = uploaded.path;
    }
  }

  if (!existing) {
    if (typeof updates.username !== "string" || typeof updates.name !== "string") {
      return NextResponse.json(
        { error: "Please provide both your name and username to complete onboarding." },
        { status: 400 }
      );
    }

    const { data: created, error: insertError } = await auth.supabase
      .from("users")
      .insert({
        auth_id: auth.user.id,
        language: "en-IN",
        style: "warm",
        speech_pace: 1.0,
        ...updates,
      })
      .select("*")
      .single();

    if (insertError) {
      if (insertError.code === "23505") {
        return NextResponse.json(
          { error: "That username is already taken. Please try another one." },
          { status: 409 }
        );
      }
      console.error("PATCH /api/me insert error:", insertError.message);
      return NextResponse.json(
        { error: "Could not save your profile. Please try again." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        profile: await withSignedPhotoUrl(created),
        warning: photoWarning,
      },
      { status: 201 }
    );
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({
      profile: await withSignedPhotoUrl(existing),
      warning: photoWarning,
    });
  }

  const { data: updated, error: updateError } = await auth.supabase
    .from("users")
    .update(updates)
    .eq("auth_id", auth.user.id)
    .select("*")
    .single();

  if (updateError) {
    if (updateError.code === "23505") {
      return NextResponse.json(
        { error: "That username is already taken. Please try another one." },
        { status: 409 }
      );
    }
    console.error("PATCH /api/me update error:", updateError.message);
    return NextResponse.json(
      { error: "Could not update your profile. Please try again." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    profile: await withSignedPhotoUrl(updated),
    warning: photoWarning,
  });
}
