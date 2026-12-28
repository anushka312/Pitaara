import "server-only";
import { randomBytes } from "node:crypto";
import { getNextReleaseAt } from "@/lib/circles";
import { createAdminClient } from "@/lib/supabase/admin";

export const DEMO_PRIMARY_EMAIL = "ananya@demo.pitaara.app";

interface DemoPersona {
  key: "ananya" | "nani" | "arjun" | "meera";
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
    language: "en-IN",
    style: "simple",
    speech_pace: 1.0,
  },
  {
    key: "nani",
    email: "nani@demo.pitaara.app",
    username: "demo_nani",
    name: "Nani",
    age: 72,
    gender: "female",
    language: "hi-IN",
    style: "simple",
    speech_pace: 0.9,
  },
  {
    key: "arjun",
    email: "arjun@demo.pitaara.app",
    username: "demo_arjun",
    name: "Arjun",
    age: 27,
    gender: "male",
    language: "ta-IN",
    style: "casual",
    speech_pace: 1.0,
  },
  {
    key: "meera",
    email: "meera@demo.pitaara.app",
    username: "demo_meera",
    name: "Meera",
    age: 25,
    gender: "female",
    language: "en-IN",
    style: "casual",
    speech_pace: 1.0,
  },
];

const DEMO_INVITE_CODES = {
  family: "DEMOFAM1",
  nani: "DEMONAN1",
  arjun: "DEMOARJ1",
  meera: "DEMOMEE1",
} as const;

type AdminClient = ReturnType<typeof createAdminClient>;

async function ensureAuthUserId(admin: AdminClient, persona: DemoPersona): Promise<string> {
  // Check existing public.users profile first (fastest path on resets)
  const { data: existingProfile } = await admin
    .from("users")
    .select("auth_id")
    .eq("username", persona.username)
    .maybeSingle();

  if (existingProfile?.auth_id) {
    return existingProfile.auth_id as string;
  }

  // Create Auth user if missing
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

  // If the auth user already existed without a public.users row, resolve via generateLink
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
  const { data, error } = await admin
    .from("users")
    .upsert(
      {
        auth_id: authId,
        username: persona.username,
        name: persona.name,
        age: persona.age,
        gender: persona.gender,
        language: persona.language,
        style: persona.style,
        speech_pace: persona.speech_pace,
      },
      { onConflict: "auth_id" }
    )
    .select("id")
    .single();

  if (error || !data?.id) {
    throw new Error(
      `Could not upsert demo profile (${persona.username}): ${error?.message ?? "missing id"}`
    );
  }

  return data.id as string;
}

/**
 * Idempotently resets and re-seeds the shared Pitaara demo accounts,
 * circles, multilingual chats, Pitaara recap boxes, translations, and saves.
 * Strictly scoped to @demo.pitaara.app accounts and DEMO* invite codes —
 * never modifies real users' data.
 */
export async function resetAndSeedDemoData(
  admin: AdminClient = createAdminClient()
): Promise<{ primaryUserId: string; primaryEmail: string }> {
  const userIds: Record<DemoPersona["key"], string> = {
    ananya: "",
    nani: "",
    arjun: "",
    meera: "",
  };

  for (const persona of DEMO_PERSONAS) {
    const authId = await ensureAuthUserId(admin, persona);
    userIds[persona.key] = await ensureUserProfile(admin, authId, persona);
  }

  const allDemoUserIds = Object.values(userIds);
  const allDemoCodes = Object.values(DEMO_INVITE_CODES);

  // 1. Wipe previous saves by demo users
  await admin.from("saves").delete().in("user_id", allDemoUserIds);

  // 2. Wipe previous demo circles (and any extra circles created by demo_ananya)
  // Cascade deletes circle_members, posts, translations, and saves in those circles.
  await admin.from("circles").delete().in("invite_code", allDemoCodes);
  await admin.from("circles").delete().eq("created_by", userIds.ananya);

  // 3. Re-create the 4 demo circles
  const { data: circlesData, error: circlesError } = await admin
    .from("circles")
    .insert([
      {
        name: "Kapoor Family",
        type: "family",
        invite_code: DEMO_INVITE_CODES.family,
        created_by: userIds.ananya,
        recap_day: "sunday",
        recap_time: "18:00:00",
        timezone: "Asia/Kolkata",
      },
      {
        name: null,
        type: "direct",
        invite_code: DEMO_INVITE_CODES.nani,
        created_by: userIds.ananya,
        recap_day: "sunday",
        recap_time: "18:00:00",
        timezone: "Asia/Kolkata",
      },
      {
        name: null,
        type: "direct",
        invite_code: DEMO_INVITE_CODES.arjun,
        created_by: userIds.ananya,
        recap_day: "sunday",
        recap_time: "18:00:00",
        timezone: "Asia/Kolkata",
      },
      {
        name: null,
        type: "direct",
        invite_code: DEMO_INVITE_CODES.meera,
        created_by: userIds.ananya,
        recap_day: "sunday",
        recap_time: "18:00:00",
        timezone: "Asia/Kolkata",
      },
    ])
    .select("id, invite_code");

  if (circlesError || !circlesData) {
    throw new Error(`Could not create demo circles: ${circlesError?.message ?? "unknown"}`);
  }

  const circleByCode = new Map<string, string>();
  for (const row of circlesData) {
    circleByCode.set(row.invite_code as string, row.id as string);
  }

  const familyCircleId = circleByCode.get(DEMO_INVITE_CODES.family)!;
  const naniCircleId = circleByCode.get(DEMO_INVITE_CODES.nani)!;
  const arjunCircleId = circleByCode.get(DEMO_INVITE_CODES.arjun)!;
  const meeraCircleId = circleByCode.get(DEMO_INVITE_CODES.meera)!;

  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 60 * 60 * 1000).toISOString();
  const daysAgo = (d: number) => new Date(now - d * 24 * 60 * 60 * 1000).toISOString();
  const joinedAt = daysAgo(14);
  const nextReleaseAt = getNextReleaseAt({
    recapDay: "sunday",
    recapTime: "18:00:00",
    timezone: "Asia/Kolkata",
    from: new Date(now),
  });
  const lastOpenedReleaseAt = daysAgo(2);

  // 4. Add circle members (all joined)
  const { error: membersError } = await admin.from("circle_members").insert([
    { circle_id: familyCircleId, user_id: userIds.ananya, role: "admin", status: "joined", joined_at: joinedAt },
    { circle_id: familyCircleId, user_id: userIds.nani, role: "member", status: "joined", joined_at: joinedAt },
    { circle_id: familyCircleId, user_id: userIds.arjun, role: "member", status: "joined", joined_at: joinedAt },
    { circle_id: familyCircleId, user_id: userIds.meera, role: "member", status: "joined", joined_at: joinedAt },

    { circle_id: naniCircleId, user_id: userIds.ananya, role: "member", status: "joined", joined_at: joinedAt },
    { circle_id: naniCircleId, user_id: userIds.nani, role: "member", status: "joined", joined_at: joinedAt },

    { circle_id: arjunCircleId, user_id: userIds.ananya, role: "member", status: "joined", joined_at: joinedAt },
    { circle_id: arjunCircleId, user_id: userIds.arjun, role: "member", status: "joined", joined_at: joinedAt },

    { circle_id: meeraCircleId, user_id: userIds.ananya, role: "member", status: "joined", joined_at: joinedAt },
    { circle_id: meeraCircleId, user_id: userIds.meera, role: "member", status: "joined", joined_at: joinedAt },
  ]);

  if (membersError) {
    throw new Error(`Could not insert demo members: ${membersError.message}`);
  }

  // 5. Seed realistic direct messages + Pitaara recap moments (both opened & sealed)
  const postRows = [
    // Direct chat with Nani (Hindi <-> English)
    {
      circle_id: naniCircleId,
      sender_id: userIds.nani,
      kind: "text",
      original_text: "बेटा, आज मैंने तुम्हारे लिए गाजर का हलवा बनाया है। शाम को आना।",
      original_language: "hi-IN",
      delivery: "now",
      status: "shared",
      translation_status: "ready",
      created_at: hoursAgo(6),
    },
    {
      circle_id: naniCircleId,
      sender_id: userIds.ananya,
      kind: "text",
      original_text: "Yay Nani! I'll come right after college around 5 pm.",
      original_language: "en-IN",
      delivery: "now",
      status: "shared",
      translation_status: "ready",
      created_at: hoursAgo(5.5),
    },
    {
      circle_id: naniCircleId,
      sender_id: userIds.nani,
      kind: "text",
      original_text: "शाबाश, अपने साथ स्वेटर ज़रूर लाना। ठंड बढ़ गई है।",
      original_language: "hi-IN",
      delivery: "now",
      status: "shared",
      translation_status: "ready",
      created_at: hoursAgo(2),
    },

    // Direct chat with Arjun (Tamil <-> English)
    {
      circle_id: arjunCircleId,
      sender_id: userIds.arjun,
      kind: "text",
      original_text: "என் exam ரொம்ப நல்லா போச்சு! இன்னைக்கு ராத்திரி எனக்கு phone பண்ணுங்க.",
      original_language: "ta-IN",
      delivery: "now",
      status: "shared",
      translation_status: "ready",
      created_at: hoursAgo(4),
    },
    {
      circle_id: arjunCircleId,
      sender_id: userIds.ananya,
      kind: "text",
      original_text: "So proud of you!! I'll call you after dinner.",
      original_language: "en-IN",
      delivery: "now",
      status: "shared",
      translation_status: "ready",
      created_at: hoursAgo(3),
    },

    // Direct chat with Meera (English)
    {
      circle_id: meeraCircleId,
      sender_id: userIds.meera,
      kind: "text",
      original_text: "Found the old Shimla photos from 2018 — saving them for Sunday's Pitaara!",
      original_language: "en-IN",
      delivery: "now",
      status: "shared",
      translation_status: "ready",
      created_at: hoursAgo(1.5),
    },

    // Kapoor Family — Opened Pitaara box (released 2 days ago)
    {
      circle_id: familyCircleId,
      sender_id: userIds.nani,
      kind: "text",
      original_text: "रविवार को सब लोग घर पर थे, बहुत अच्छा लगा। अगली बार भी जल्दी आना।",
      original_language: "hi-IN",
      delivery: "recap",
      release_at: lastOpenedReleaseAt,
      status: "shared",
      translation_status: "ready",
      created_at: daysAgo(4),
    },
    {
      circle_id: familyCircleId,
      sender_id: userIds.arjun,
      kind: "text",
      original_text: "சென்னையில் மழை பெய்கிறது, சூடான filter coffee குடித்துக்கொண்டு இருக்கிறேன்!",
      original_language: "ta-IN",
      delivery: "recap",
      release_at: lastOpenedReleaseAt,
      status: "shared",
      translation_status: "ready",
      created_at: daysAgo(3),
    },
    {
      circle_id: familyCircleId,
      sender_id: userIds.meera,
      kind: "text",
      original_text: "Cooked dal makhani from Nani's recipe and it actually tasted like home!",
      original_language: "en-IN",
      delivery: "recap",
      release_at: lastOpenedReleaseAt,
      status: "shared",
      translation_status: "ready",
      created_at: daysAgo(2.5),
    },

    // Kapoor Family — Sealed Pitaara box (waiting for next Sunday 18:00 IST or "Open now")
    {
      circle_id: familyCircleId,
      sender_id: userIds.nani,
      kind: "text",
      original_text: "छत पर आज बहुत प्यारी धूप निकली है। तुम्हारे बचपन की एक मज़ेदार बात याद आई।",
      original_language: "hi-IN",
      delivery: "recap",
      release_at: nextReleaseAt,
      status: "shared",
      translation_status: "ready",
      created_at: hoursAgo(8),
    },
    {
      circle_id: familyCircleId,
      sender_id: userIds.meera,
      kind: "text",
      original_text: "Booked our train tickets for the long weekend — surprise destination!",
      original_language: "en-IN",
      delivery: "recap",
      release_at: nextReleaseAt,
      status: "shared",
      translation_status: "ready",
      created_at: hoursAgo(5),
    },
  ];

  const { data: insertedPosts, error: postsError } = await admin
    .from("posts")
    .insert(postRows)
    .select("id, original_text");

  if (postsError || !insertedPosts) {
    throw new Error(`Could not insert demo posts: ${postsError?.message ?? "unknown"}`);
  }

  const postIdByText = new Map<string, string>();
  for (const row of insertedPosts) {
    if (row.original_text) {
      postIdByText.set(row.original_text as string, row.id as string);
    }
  }

  // 6. Seed pre-computed translations so demo chats & recap show translated text immediately
  const translationSeed: Array<{
    original: string;
    language: string;
    style: string;
    text: string;
    speaker: string;
    sender_gender: string;
  }> = [
    {
      original: "बेटा, आज मैंने तुम्हारे लिए गाजर का हलवा बनाया है। शाम को आना।",
      language: "en-IN",
      style: "simple",
      text: "Dear, I made gajar ka halwa for you today. Come over in the evening.",
      speaker: "ishita_en_social",
      sender_gender: "female",
    },
    {
      original: "शाबाश, अपने साथ स्वेटर ज़रूर लाना। ठंड बढ़ गई है।",
      language: "en-IN",
      style: "simple",
      text: "Good! Make sure to bring a sweater with you — it has gotten cold.",
      speaker: "ishita_en_social",
      sender_gender: "female",
    },
    {
      original: "என் exam ரொம்ப நல்லா போச்சு! இன்னைக்கு ராத்திரி எனக்கு phone பண்ணுங்க.",
      language: "en-IN",
      style: "simple",
      text: "My exam went really well! Call me tonight.",
      speaker: "shubh_enhi_ads",
      sender_gender: "male",
    },
    {
      original: "रविवार को सब लोग घर पर थे, बहुत अच्छा लगा। अगली बार भी जल्दी आना।",
      language: "en-IN",
      style: "simple",
      text: "It felt so good having everyone home on Sunday. Come back soon next time too.",
      speaker: "ishita_en_social",
      sender_gender: "female",
    },
    {
      original: "சென்னையில் மழை பெய்கிறது, சூடான filter coffee குடித்துக்கொண்டு இருக்கிறேன்!",
      language: "en-IN",
      style: "simple",
      text: "It is raining in Chennai and I am sipping hot filter coffee!",
      speaker: "shubh_enhi_ads",
      sender_gender: "male",
    },
    {
      original: "छत पर आज बहुत प्यारी धूप निकली है। तुम्हारे बचपन की एक मज़ेदार बात याद आई।",
      language: "en-IN",
      style: "simple",
      text: "The sunshine on the terrace is so lovely today. I remembered a funny story from your childhood.",
      speaker: "ishita_en_social",
      sender_gender: "female",
    },
  ];

  const translationRows = translationSeed
    .map((item) => {
      const postId = postIdByText.get(item.original);
      if (!postId) return null;
      return {
        post_id: postId,
        language: item.language,
        style: item.style,
        speech_pace: 1.0,
        speaker: item.speaker,
        sender_gender: item.sender_gender,
        text: item.text,
        audio_path: null,
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  if (translationRows.length > 0) {
    // Fallback without speaker/sender_gender if DB hasn't run the latest column migration
    const { error: trError } = await admin.from("translations").insert(translationRows);
    if (trError) {
      const minimalRows = translationRows.map((row) => ({
        post_id: row.post_id,
        language: row.language,
        style: row.style,
        speech_pace: row.speech_pace,
        text: row.text,
        audio_path: row.audio_path,
      }));
      await admin.from("translations").insert(minimalRows);
    }
  }

  // 7. Save 2 moments for demo_ananya so /saved is populated
  const savedPostIds = [
    postIdByText.get("बेटा, आज मैंने तुम्हारे लिए गाजर का हलवा बनाया है। शाम को आना।"),
    postIdByText.get("Cooked dal makhani from Nani's recipe and it actually tasted like home!"),
  ].filter((id): id is string => Boolean(id));

  if (savedPostIds.length > 0) {
    await admin.from("saves").insert(
      savedPostIds.map((postId) => ({
        user_id: userIds.ananya,
        post_id: postId,
      }))
    );
  }

  return {
    primaryUserId: userIds.ananya,
    primaryEmail: DEMO_PRIMARY_EMAIL,
  };
}
