import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/server";
import {
  SUPPORTED_TTS_LANGUAGES,
  SarvamApiError,
  type SarvamTtsLanguage,
  synthesizeSpeech,
} from "@/lib/sarvam";

const ALLOWED_LANGUAGES = new Set<string>(SUPPORTED_TTS_LANGUAGES);

const SAMPLE_SENTENCES: Record<SarvamTtsLanguage, string> = {
  "en-IN": "Hello! Your family's moments from this week are ready to hear on Pitaara.",
  "hi-IN": "नमस्ते! आपके परिवार के इस हफ्ते के पल पिटारा में सुनने के लिए तैयार हैं।",
  "bn-IN": "নমস্কার! আপনার পরিবারের এই সপ্তাহের মুহূর্তগুলো পিটারায় শোনার জন্য প্রস্তুত।",
  "gu-IN": "નમસ્તે! તમારા પરિવારની આ અઠવાડિયાની પળો પિટારામાં સાંભળવા માટે તૈયાર છે.",
  "kn-IN": "ನಮಸ್ಕಾರ! ನಿಮ್ಮ ಕುಟುಂಬದ ಈ ವಾರದ ಕ್ಷಣಗಳು ಪಿಟಾರಾದಲ್ಲಿ ಕೇಳಲು ಸಿದ್ಧವಾಗಿವೆ.",
  "ml-IN": "നമസ്കാരം! ഈ ആഴ്ചയിലെ നിങ്ങളുടെ കുടുംബത്തിന്റെ നിമിഷങ്ങൾ പിറ്റാരയിൽ കേൾക്കാൻ തയ്യാറാണ്.",
  "mr-IN": "नमस्कार! तुमच्या कुटुंबाचे या आठवड्याचे क्षण पिटारामध्ये ऐकण्यासाठी तयार आहेत.",
  "od-IN": "ନମସ୍କାର! ଆପଣଙ୍କ ପରିବାରର ଏହି ସପ୍ତାହର ମୁହୂର୍ତ୍ତଗୁଡ଼ିକ ପିଟାରାରେ ଶୁଣିବା ପାଇଁ ପ୍ରସ୍ତୁତ।",
  "pa-IN": "ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਤੁਹਾਡੇ ਪਰਿਵਾਰ ਦੇ ਇਸ ਹਫ਼ਤੇ ਦੇ ਪਲ ਪਿਟਾਰਾ ਵਿੱਚ ਸੁਣਨ ਲਈ ਤਿਆਰ ਹਨ।",
  "ta-IN": "வணக்கம்! உங்கள் குடும்பத்தின் இந்த வார தருணங்கள் பிடாராவில் கேட்கத் தயாராக உள்ளன.",
  "te-IN": "నమస్కారం! మీ కుటుంబం యొక్క ఈ వారం క్షణాలు పిటారాలో వినడానికి సిద్ధంగా ఉన్నాయి.",
};

/**
 * POST /api/voice/sample
 * Synthesizes a short sample clip with Sarvam bulbul:v4-flash using the user's
 * selected language, voice (gender), and speaking speed (pace) without saving to storage.
 */
export async function POST(request: Request) {
  const auth = await requireApiProfile();
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown> = {};
  try {
    const parsed = await request.json();
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      body = parsed as Record<string, unknown>;
    }
  } catch {
    // Allow empty body — defaults come from profile.
  }

  const rawLang =
    typeof body.language === "string" && body.language.trim()
      ? body.language.trim()
      : auth.profile.language || "en-IN";
  const languageCode = (ALLOWED_LANGUAGES.has(rawLang)
    ? rawLang
    : "en-IN") as SarvamTtsLanguage;

  const rawPace =
    body.pace !== undefined && body.pace !== null && body.pace !== ""
      ? Number(body.pace)
      : Number(auth.profile.speech_pace ?? 1.0);
  const pace =
    Number.isFinite(rawPace) && rawPace >= 0.5 && rawPace <= 2.0
      ? Number(rawPace.toFixed(2))
      : 1.0;

  const gender =
    typeof body.gender === "string" && body.gender.trim()
      ? body.gender.trim()
      : auth.profile.gender;

  const sampleText = SAMPLE_SENTENCES[languageCode] ?? SAMPLE_SENTENCES["en-IN"];

  try {
    const result = await synthesizeSpeech({
      text: sampleText,
      languageCode,
      pace,
      speaker: auth.profile.voice_id,
      gender,
      outputCodec: "mp3",
      sampleRate: 24000,
    });

    return NextResponse.json({
      audio_data_url: `data:${result.contentType};base64,${result.audioBase64}`,
      speaker: result.speaker,
      language: languageCode,
      pace,
      text: sampleText,
    });
  } catch (err) {
    if (err instanceof SarvamApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/voice/sample error:", err);
    return NextResponse.json(
      { error: "Could not play voice sample right now." },
      { status: 500 }
    );
  }
}
