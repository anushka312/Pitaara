import "server-only";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { MEDIA_BUCKET } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";

export const DEMO_PRIMARY_EMAIL = "ananya@demo.pitaara.app";

interface DemoPersona {
  key: "ananya" | "nani" | "meera" | "arjun";
  email: string;
  username: string;
  name: string;
  age: number;
  gender: "female" | "male";
  language: string;
  style: string;
  speech_pace: number;
}

const DEMO_PERSONAS: DemoPersona[] = [
  {
    key: "ananya",
    email: DEMO_PRIMARY_EMAIL,
    username: "demo_ananya",
    name: "Ananya Kapoor",
    age: 24,
    gender: "female",
    language: "hi-IN",
    style: "simple",
    speech_pace: 1.0,
  },
  {
    key: "nani",
    email: "nani@demo.pitaara.app",
    username: "demo_nani",
    name: "Naani",
    age: 72,
    gender: "female",
    language: "gu-IN",
    style: "simple",
    speech_pace: 0.9,
  },
  {
    key: "meera",
    email: "meera@demo.pitaara.app",
    username: "demo_meera",
    name: "Meera",
    age: 25,
    gender: "female",
    language: "ta-IN",
    style: "casual",
    speech_pace: 1.0,
  },
  {
    key: "arjun",
    email: "arjun@demo.pitaara.app",
    username: "demo_arjun",
    name: "Arjun",
    age: 27,
    gender: "male",
    language: "bn-IN",
    style: "casual",
    speech_pace: 1.0,
  },
];

const DEMO_INVITE_CODES = {
  group: "DEMOFAM1",
  nani: "DEMONAN1",
  meera: "DEMOMEE1",
  arjun: "DEMOARJ1",
} as const;

const DEMO_MEDIA_FILES: Array<{ relPath: string; contentType: string }> = [
  { relPath: "ananya_and_naani/nani_gj_1.mp3", contentType: "audio/mpeg" },
  { relPath: "ananya_and_naani/ananya_hi_1.mp3", contentType: "audio/mpeg" },
  { relPath: "ananya_and_naani/nani_gj_2.mp3", contentType: "audio/mpeg" },
  { relPath: "ananya_and_naani/ananya_hi_2.mp3", contentType: "audio/mpeg" },
  { relPath: "ananya_and_naani/thepla.jpg", contentType: "image/jpeg" },

  { relPath: "meera_and_ananya/meera_tm_1.mp3", contentType: "audio/mpeg" },
  { relPath: "meera_and_ananya/ananya_hi_3.mp3", contentType: "audio/mpeg" },

  { relPath: "arjun_and_ananya/arjun_bn_1.mp3", contentType: "audio/mpeg" },
  { relPath: "arjun_and_ananya/ananya_hi_4.mp3", contentType: "audio/mpeg" },

  { relPath: "group_chat/meera_tm_c1.mp3", contentType: "audio/mpeg" },
  { relPath: "group_chat/arjun_bn_c1.mp3", contentType: "audio/mpeg" },
  { relPath: "group_chat/ananya_hi_c1.mp3", contentType: "audio/mpeg" },
  { relPath: "group_chat/meera_tm_c2.mp3", contentType: "audio/mpeg" },
  { relPath: "group_chat/arjun_bn_c2.mp3", contentType: "audio/mpeg" },
  { relPath: "group_chat/park.jpg", contentType: "image/jpeg" },

  { relPath: "recap/ananya_recap.mp3", contentType: "audio/mpeg" },
  { relPath: "recap/kheer.jpg", contentType: "image/jpeg" },
  { relPath: "recap/meera_recap.mp3", contentType: "audio/mpeg" },
  { relPath: "recap/rose.jpg", contentType: "image/jpeg" },
  { relPath: "recap/arjun_recap.mp3", contentType: "audio/mpeg" },
  { relPath: "recap/rainbow.jpg", contentType: "image/jpeg" },
];

type AdminClient = ReturnType<typeof createAdminClient>;

async function ensureAuthUserId(admin: AdminClient, persona: DemoPersona): Promise<string> {
  const { data: existingProfile } = await admin
    .from("users")
    .select("auth_id")
    .eq("username", persona.username)
    .maybeSingle();

  if (existingProfile?.auth_id) {
    return existingProfile.auth_id as string;
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: persona.email,
    email_confirm: true,
    password: randomBytes(24).toString("base64url"),
    user_metadata: {
      full_name: persona.name,
      name: persona.name,
      is_demo: true,
    },
  });

  if (created?.user?.id) {
    return created.user.id;
  }

  if (createError && createError.message.toLowerCase().includes("already")) {
    const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email: persona.email,
    });
    if (!linkError && linkData?.user?.id) {
      return linkData.user.id;
    }
  }

  throw new Error(
    `Could not ensure demo auth user (${persona.email}): ${createError?.message ?? "unknown error"}`
  );
}

async function ensureUserProfile(
  admin: AdminClient,
  authId: string,
  persona: DemoPersona
): Promise<string> {
  const { data: existing } = await admin
    .from("users")
    .select("id")
    .eq("auth_id", authId)
    .maybeSingle();

  if (existing?.id) {
    // Keep profile language/name aligned with the demo spec without overwriting photo_path
    await admin
      .from("users")
      .update({
        name: persona.name,
        language: persona.language,
        gender: persona.gender,
      })
      .eq("id", existing.id);
    return existing.id as string;
  }

  const { data, error } = await admin
    .from("users")
    .insert({
      auth_id: authId,
      username: persona.username,
      name: persona.name,
      age: persona.age,
      gender: persona.gender,
      language: persona.language,
      style: persona.style,
      speech_pace: persona.speech_pace,
    })
    .select("id")
    .single();

  if (error || !data?.id) {
    throw new Error(
      `Could not create demo profile (${persona.username}): ${error?.message ?? "missing id"}`
    );
  }

  return data.id as string;
}

async function ensureDemoPeople(admin: AdminClient): Promise<Record<DemoPersona["key"], string>> {
  const userIds: Record<DemoPersona["key"], string> = {
    ananya: "",
    nani: "",
    meera: "",
    arjun: "",
  };

  for (const persona of DEMO_PERSONAS) {
    const authId = await ensureAuthUserId(admin, persona);
    userIds[persona.key] = await ensureUserProfile(admin, authId, persona);
  }

  return userIds;
}

async function loadDemoMediaBuffer(relPath: string, origin?: string): Promise<Buffer | null> {
  // Prefer fetching from the deployed/local public URL (works on Vercel serverless),
  // with a filesystem fallback for local dev.
  if (origin) {
    try {
      const res = await fetch(new URL(`/demo-media/${relPath}`, origin));
      if (res.ok) {
        return Buffer.from(await res.arrayBuffer());
      }
    } catch {
      // fall through to fs fallback
    }
  }

  try {
    const filePath = path.join(process.cwd(), "public", "demo-media", relPath);
    return await readFile(filePath);
  } catch {
    return null;
  }
}

async function uploadDemoMediaToPrivateBucket(
  admin: AdminClient,
  origin?: string
): Promise<void> {
  // Check which files already exist under demo/ sub-folders to avoid re-uploading
  const folders = ["ananya_and_naani", "meera_and_ananya", "arjun_and_ananya", "group_chat", "recap"];
  const existingPaths = new Set<string>();

  await Promise.all(
    folders.map(async (folder) => {
      const { data } = await admin.storage.from(MEDIA_BUCKET).list(`demo/${folder}`);
      for (const item of data ?? []) {
        if (item.name) existingPaths.add(`demo/${folder}/${item.name}`);
      }
    })
  );

  await Promise.all(
    DEMO_MEDIA_FILES.map(async ({ relPath, contentType }) => {
      const storagePath = `demo/${relPath}`;
      if (existingPaths.has(storagePath)) return;
      const buffer = await loadDemoMediaBuffer(relPath, origin);
      if (!buffer) return;
      const { error } = await admin.storage.from(MEDIA_BUCKET).upload(storagePath, buffer, {
        contentType,
        upsert: true,
      });
      if (error) {
        console.error(`[demo] media upload failed (${storagePath}):`, error.message);
      }
    })
  );
}

async function ensureDemoCircles(
  admin: AdminClient,
  userIds: Record<DemoPersona["key"], string>
): Promise<Map<string, string>> {
  const { data: existingCircles } = await admin
    .from("circles")
    .select("id, invite_code")
    .in("invite_code", Object.values(DEMO_INVITE_CODES));

  const circleByCode = new Map<string, string>();
  for (const row of existingCircles ?? []) {
    circleByCode.set(row.invite_code as string, row.id as string);
  }

  const joinedAt = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();

  const definitions: Array<{
    code: string;
    name: string | null;
    type: "friends" | "direct";
    members: Array<{ key: DemoPersona["key"]; role: string }>;
  }> = [
    {
      code: DEMO_INVITE_CODES.group,
      name: "Ananya, Meera & Arjun",
      type: "friends",
      members: [
        { key: "ananya", role: "admin" },
        { key: "meera", role: "member" },
        { key: "arjun", role: "member" },
      ],
    },
    {
      code: DEMO_INVITE_CODES.nani,
      name: null,
      type: "direct",
      members: [
        { key: "ananya", role: "member" },
        { key: "nani", role: "member" },
      ],
    },
    {
      code: DEMO_INVITE_CODES.meera,
      name: null,
      type: "direct",
      members: [
        { key: "ananya", role: "member" },
        { key: "meera", role: "member" },
      ],
    },
    {
      code: DEMO_INVITE_CODES.arjun,
      name: null,
      type: "direct",
      members: [
        { key: "ananya", role: "member" },
        { key: "arjun", role: "member" },
      ],
    },
  ];

  for (const def of definitions) {
    if (circleByCode.has(def.code)) continue;

    const { data: circle, error: circleError } = await admin
      .from("circles")
      .insert({
        name: def.name,
        type: def.type,
        invite_code: def.code,
        created_by: userIds.ananya,
        recap_day: "sunday",
        recap_time: "18:00:00",
        timezone: "Asia/Kolkata",
      })
      .select("id")
      .single();

    if (circleError || !circle?.id) {
      throw new Error(
        `Could not create demo circle (${def.code}): ${circleError?.message ?? "unknown"}`
      );
    }

    const { error: membersError } = await admin.from("circle_members").insert(
      def.members.map((m) => ({
        circle_id: circle.id,
        user_id: userIds[m.key],
        role: m.role,
        status: "joined",
        joined_at: joinedAt,
      }))
    );

    if (membersError) {
      throw new Error(`Could not insert demo members (${def.code}): ${membersError.message}`);
    }

    circleByCode.set(def.code, circle.id as string);
  }

  return circleByCode;
}

async function seedDemoConversations(
  admin: AdminClient,
  userIds: Record<DemoPersona["key"], string>,
  circleByCode: Map<string, string>,
  origin?: string
): Promise<void> {
  await uploadDemoMediaToPrivateBucket(admin, origin);

  const groupCircleId = circleByCode.get(DEMO_INVITE_CODES.group)!;
  const naniCircleId = circleByCode.get(DEMO_INVITE_CODES.nani)!;
  const meeraCircleId = circleByCode.get(DEMO_INVITE_CODES.meera)!;
  const arjunCircleId = circleByCode.get(DEMO_INVITE_CODES.arjun)!;

  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 60 * 60 * 1000).toISOString();
  const daysAgo = (d: number) => new Date(now - d * 24 * 60 * 60 * 1000).toISOString();
  const releasedAt = daysAgo(1);

  const postRows = [
    // Naani and Ananya (Gujarati <-> Hindi)
    {
      circle_id: naniCircleId,
      sender_id: userIds.nani,
      kind: "voice",
      audio_path: "demo/ananya_and_naani/nani_gj_1.mp3",
      photo_path: null,
      original_text: "બેટા, જમી લીધું? કામમાં ખાવાનું ભૂલતી નહીં.",
      original_language: "gu-IN",
      delivery: "now",
      status: "shared",
      translation_status: "ready",
      created_at: hoursAgo(8),
    },
    {
      circle_id: naniCircleId,
      sender_id: userIds.ananya,
      kind: "voice",
      audio_path: "demo/ananya_and_naani/ananya_hi_1.mp3",
      photo_path: null,
      original_text: "हाँ नानी, अभी दाल-चावल खाया। आपने दवाई ली?",
      original_language: "hi-IN",
      delivery: "now",
      status: "shared",
      translation_status: "ready",
      created_at: hoursAgo(7.5),
    },
    {
      circle_id: naniCircleId,
      sender_id: userIds.nani,
      kind: "voice",
      audio_path: "demo/ananya_and_naani/nani_gj_2.mp3",
      photo_path: "demo/ananya_and_naani/thepla.jpg",
      original_text: "હા, લઈ લીધી. જો, આજે તારા માટે થેપલા બનાવ્યા છે.",
      original_language: "gu-IN",
      delivery: "now",
      status: "shared",
      translation_status: "ready",
      created_at: hoursAgo(7),
    },
    {
      circle_id: naniCircleId,
      sender_id: userIds.ananya,
      kind: "voice",
      audio_path: "demo/ananya_and_naani/ananya_hi_2.mp3",
      photo_path: null,
      original_text: "वाह! देखकर ही भूख लग गई। मेरे लिए डिब्बा भरकर रखना।",
      original_language: "hi-IN",
      delivery: "now",
      status: "shared",
      translation_status: "ready",
      created_at: hoursAgo(6.5),
    },

    // Meera and Ananya — Interview talk (swapped: Tamil <-> Hindi)
    {
      circle_id: meeraCircleId,
      sender_id: userIds.meera,
      kind: "voice",
      audio_path: "demo/meera_and_ananya/meera_tm_1.mp3",
      photo_path: null,
      original_text: "அனன்யா, உன்னோட இன்டர்வியூ எப்படி போச்சு?",
      original_language: "ta-IN",
      delivery: "now",
      status: "shared",
      translation_status: "ready",
      created_at: hoursAgo(5),
    },
    {
      circle_id: meeraCircleId,
      sender_id: userIds.ananya,
      kind: "voice",
      audio_path: "demo/meera_and_ananya/ananya_hi_3.mp3",
      photo_path: null,
      original_text: "बहुत अच्छा हुआ! अगले हफ़्ते जवाब आएगा।",
      original_language: "hi-IN",
      delivery: "now",
      status: "shared",
      translation_status: "ready",
      created_at: hoursAgo(4.5),
    },

    // Arjun and Ananya — Sunday talk (swapped: Bengali <-> Hindi)
    {
      circle_id: arjunCircleId,
      sender_id: userIds.arjun,
      kind: "voice",
      audio_path: "demo/arjun_and_ananya/arjun_bn_1.mp3",
      photo_path: null,
      original_text: "অনন্যা, রবিবার দেখা করব?",
      original_language: "bn-IN",
      delivery: "now",
      status: "shared",
      translation_status: "ready",
      created_at: hoursAgo(4),
    },
    {
      circle_id: arjunCircleId,
      sender_id: userIds.ananya,
      kind: "voice",
      audio_path: "demo/arjun_and_ananya/ananya_hi_4.mp3",
      photo_path: null,
      original_text: "हाँ, पक्का! मैं शाम पाँच बजे आ जाऊँगी।",
      original_language: "hi-IN",
      delivery: "now",
      status: "shared",
      translation_status: "ready",
      created_at: hoursAgo(3.5),
    },

    // Group: Ananya, Meera, Arjun
    {
      circle_id: groupCircleId,
      sender_id: userIds.meera,
      kind: "voice",
      audio_path: "demo/group_chat/meera_tm_c1.mp3",
      photo_path: null,
      original_text: "ஞாயிற்றுக்கிழமை யார் என்ன கொண்டு வர்றீங்க?",
      original_language: "ta-IN",
      delivery: "now",
      status: "shared",
      translation_status: "ready",
      created_at: hoursAgo(3),
    },
    {
      circle_id: groupCircleId,
      sender_id: userIds.arjun,
      kind: "voice",
      audio_path: "demo/group_chat/arjun_bn_c1.mp3",
      photo_path: null,
      original_text: "আমি মিষ্টি দই আর রসগোল্লা আনব।",
      original_language: "bn-IN",
      delivery: "now",
      status: "shared",
      translation_status: "ready",
      created_at: hoursAgo(2.5),
    },
    {
      circle_id: groupCircleId,
      sender_id: userIds.ananya,
      kind: "voice",
      audio_path: "demo/group_chat/ananya_hi_c1.mp3",
      photo_path: "demo/group_chat/park.jpg",
      original_text: "देखो, मैंने जगह सोच ली है। यह पार्क कैसा रहेगा?",
      original_language: "hi-IN",
      delivery: "now",
      status: "shared",
      translation_status: "ready",
      created_at: hoursAgo(2),
    },
    {
      circle_id: groupCircleId,
      sender_id: userIds.meera,
      kind: "voice",
      audio_path: "demo/group_chat/meera_tm_c2.mp3",
      photo_path: null,
      original_text: "சூப்பரா இருக்கு! நான் லெமன் சாதம் கொண்டு வர்றேன்.",
      original_language: "ta-IN",
      delivery: "now",
      status: "shared",
      translation_status: "ready",
      created_at: hoursAgo(1.5),
    },
    {
      circle_id: groupCircleId,
      sender_id: userIds.arjun,
      kind: "voice",
      audio_path: "demo/group_chat/arjun_bn_c2.mp3",
      photo_path: null,
      original_text: "দারুণ, তাহলে রবিবার দেখা হচ্ছে।",
      original_language: "bn-IN",
      delivery: "now",
      status: "shared",
      translation_status: "ready",
      created_at: hoursAgo(1),
    },

    // Pitaara (group recap moments — released so they appear immediately in Pitaara)
    {
      circle_id: groupCircleId,
      sender_id: userIds.ananya,
      kind: "voice",
      audio_path: "demo/recap/ananya_recap.mp3",
      photo_path: "demo/recap/kheer.jpg",
      original_text: "इस हफ़्ते मैंने पहली बार खीर बनाई। थोड़ी ज़्यादा मीठी थी, पर सब खा गए।",
      original_language: "hi-IN",
      delivery: "recap",
      release_at: releasedAt,
      status: "shared",
      translation_status: "ready",
      created_at: daysAgo(3),
    },
    {
      circle_id: groupCircleId,
      sender_id: userIds.meera,
      kind: "voice",
      audio_path: "demo/recap/meera_recap.mp3",
      photo_path: "demo/recap/rose.jpg",
      original_text: "எங்க வீட்டு மாடியில முதல் ரோஜா பூத்திருக்கு. ரொம்ப சந்தோஷமா இருக்கு.",
      original_language: "ta-IN",
      delivery: "recap",
      release_at: releasedAt,
      status: "shared",
      translation_status: "ready",
      created_at: daysAgo(2.5),
    },
    {
      circle_id: groupCircleId,
      sender_id: userIds.arjun,
      kind: "voice",
      audio_path: "demo/recap/arjun_recap.mp3",
      photo_path: "demo/recap/rainbow.jpg",
      original_text: "আজ বৃষ্টির পর রামধনু দেখলাম। তোদের কথা মনে পড়ল।",
      original_language: "bn-IN",
      delivery: "recap",
      release_at: releasedAt,
      status: "shared",
      translation_status: "ready",
      created_at: daysAgo(2),
    },
  ];

  const { error: postsError } = await admin.from("posts").insert(postRows);
  if (postsError) {
    throw new Error(`Could not insert demo posts: ${postsError.message}`);
  }
}

/**
 * Ensures the 4 demo people, their circles, and (only if empty) their voice
 * notes & photos exist WITHOUT overwriting uploaded profile pics or deleting
 * messages you added yourself.
 */
export async function ensureDemoSetup(
  admin: AdminClient = createAdminClient(),
  origin?: string
): Promise<{ primaryUserId: string; primaryEmail: string }> {
  const userIds = await ensureDemoPeople(admin);
  const circleByCode = await ensureDemoCircles(admin, userIds);
  const circleIds = Array.from(circleByCode.values());

  const { count } = await admin
    .from("posts")
    .select("id", { count: "exact", head: true })
    .in("circle_id", circleIds);

  if (!count || count === 0) {
    await seedDemoConversations(admin, userIds, circleByCode, origin);
  } else {
    // Fast no-op for already-uploaded files; ensures no demo audio/photo is missing
    await uploadDemoMediaToPrivateBucket(admin, origin);
  }

  return {
    primaryUserId: userIds.ananya,
    primaryEmail: DEMO_PRIMARY_EMAIL,
  };
}

/**
 * Wipes demo posts, translations, saves, and extra demo circles, then
 * re-seeds the 4 demo circles with the voice notes & photos from demo-media
 * while preserving uploaded profile pictures.
 */
export async function resetAndSeedDemoData(
  admin: AdminClient = createAdminClient(),
  origin?: string
): Promise<{ primaryUserId: string; primaryEmail: string }> {
  const userIds = await ensureDemoPeople(admin);
  const allDemoUserIds = Object.values(userIds);
  const allDemoCodes = Object.values(DEMO_INVITE_CODES);

  await admin.from("saves").delete().in("user_id", allDemoUserIds);
  await admin.from("circles").delete().in("invite_code", allDemoCodes);
  await admin.from("circles").delete().eq("created_by", userIds.ananya);

  const circleByCode = await ensureDemoCircles(admin, userIds);
  await seedDemoConversations(admin, userIds, circleByCode, origin);

  return {
    primaryUserId: userIds.ananya,
    primaryEmail: DEMO_PRIMARY_EMAIL,
  };
}
