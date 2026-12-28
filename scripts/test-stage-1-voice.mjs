import assert from "node:assert/strict";
import {
  createTestRunner,
  hasSarvamKey,
  loadEnvLocal,
  loadTsModule,
} from "./_helpers.mjs";

loadEnvLocal();
const helpers = loadTsModule("lib/sarvam-helpers.ts");
const sarvam = loadTsModule("lib/sarvam.ts");

const { test, skip, finish } = createTestRunner("Stage 1: Voice Flow (Sarvam AI)");

await test("uses current verified Sarvam models and limits", () => {
  assert.equal(helpers.SARVAM_STT_MODEL, "saaras:v4");
  assert.equal(helpers.SARVAM_STT_MODE, "transcribe");
  assert.equal(helpers.SARVAM_TRANSLATE_FALLBACK_MODEL, "mayura:v1");
  assert.equal(helpers.SARVAM_TRANSLATE_EXTENDED_MODEL, "sarvam-translate:v1");
  assert.equal(helpers.SARVAM_TTS_MODEL, "bulbul:v4-flash");
  assert.equal(helpers.DEFAULT_TTS_SPEAKER, "shubh_enhi_ads");
  assert.equal(helpers.DEFAULT_FEMALE_TTS_SPEAKER, "ishita_en_social");
  assert.equal(helpers.MAX_AUDIO_DURATION_SECONDS, 30);
  assert.equal(helpers.MAX_MAYURA_INPUT_CHARS, 1000);
  assert.equal(helpers.MAX_SARVAM_TRANSLATE_INPUT_CHARS, 2000);
  assert.equal(helpers.MAX_TTS_TEXT_CHARS, 2500);
  assert.equal(helpers.SUPPORTED_TTS_LANGUAGES.length, 11);
});

await test("splits long text into <= 1000-char chunks for mayura:v1", () => {
  const sentence = "कल ऑफिस में मेरी प्रस्तुति है और मैं बहुत खुश हूँ। ";
  const longText = sentence.repeat(40).trim();
  assert.ok(longText.length > 1500);
  const chunks = helpers.splitTextIntoChunks(longText, 1000);
  assert.ok(chunks.length >= 2);
  for (const chunk of chunks) {
    assert.ok(chunk.length > 0 && chunk.length <= 1000, `chunk length ${chunk.length}`);
  }
});

await test("picks verified bulbul:v4-flash persona IDs (shubh_enhi_ads male, ishita_en_social female)", () => {
  assert.equal(helpers.pickDefaultSpeaker("hi-IN", null, null), "shubh_enhi_ads");
  assert.equal(helpers.pickDefaultSpeaker("ta-IN", null, null), "shubh_enhi_ads");
  assert.equal(helpers.pickDefaultSpeaker("en-IN", null, "male"), "shubh_enhi_ads");
  assert.equal(helpers.pickDefaultSpeaker("hi-IN", null, "female"), "ishita_en_social");
  assert.equal(helpers.pickDefaultSpeaker("hi-IN", "ishita_hi_ads", "female"), "ishita_hi_ads");
  // Legacy v3 short names must fall back safely instead of sending an invalid speaker to v4-flash
  assert.equal(helpers.pickDefaultSpeaker("hi-IN", "shubh", null), "shubh_enhi_ads");
  assert.equal(helpers.pickDefaultSpeaker("hi-IN", "Priya", "female"), "ishita_en_social");
  assert.equal(helpers.pickDefaultSpeaker("hi-IN", "unknown_v4_persona", null), "shubh_enhi_ads");
});

await test("maps listener style to valid mayura:v1 modes", () => {
  assert.equal(helpers.mapStyleToMayuraMode("respectful"), "formal");
  assert.equal(helpers.mapStyleToMayuraMode("casual"), "code-mixed");
  assert.equal(helpers.mapStyleToMayuraMode("modern"), "modern-colloquial");
  assert.equal(helpers.mapStyleToMayuraMode("warm"), "classic-colloquial");
  assert.equal(helpers.mapStyleToMayuraMode("simple"), "classic-colloquial");
});

await test("mocked pipeline: Hindi (hi-IN) -> Tamil (ta-IN)", async () => {
  const prevKey = process.env.SARVAM_API_KEY;
  const prevFetch = globalThis.fetch;
  const calls = [];
  process.env.SARVAM_API_KEY = "test-mock-key";

  globalThis.fetch = async (url, init = {}) => {
    calls.push(String(url));
    if (String(url).endsWith("/speech-to-text")) {
      assert.equal(init.body.get("model"), "saaras:v4");
      assert.equal(init.body.get("mode"), "transcribe");
      assert.equal(init.body.get("language_code"), "unknown");
      return new Response(
        JSON.stringify({
          request_id: "req_stt_hi",
          transcript: "आज मैंने गाजर का हलवा बनाया।",
          language_code: "hi-IN",
          language_probability: 0.98,
        }),
        { status: 200 }
      );
    }
    if (String(url).endsWith("/translate")) {
      const payload = JSON.parse(init.body);
      assert.equal(payload.model, "mayura:v1");
      assert.equal(payload.source_language_code, "hi-IN");
      assert.equal(payload.target_language_code, "ta-IN");
      assert.equal(payload.mode, "classic-colloquial");
      assert.equal(payload.output_script, "spoken-form-in-native");
      assert.equal(payload.numerals_format, "native");
      return new Response(
        JSON.stringify({
          request_id: "req_tr_ta",
          translated_text: "இன்று நான் கேரட் அல்வா செய்தேன்.",
        }),
        { status: 200 }
      );
    }
    if (String(url).endsWith("/text-to-speech")) {
      const payload = JSON.parse(init.body);
      assert.equal(payload.model, "bulbul:v4-flash");
      assert.equal(payload.speaker, "shubh_enhi_ads");
      assert.equal(payload.language_code, "ta-IN");
      return new Response(
        JSON.stringify({
          request_id: "req_tts_ta",
          audios: [Buffer.from("fake-ta-mp3").toString("base64")],
        }),
        { status: 200 }
      );
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  try {
    const file = new File([Buffer.from("webmdata")], "note.webm", {
      type: "audio/webm;codecs=opus",
    });
    const stt = await sarvam.transcribeAudio({ file });
    assert.equal(stt.languageCode, "hi-IN");

    const tr = await sarvam.translateTextForPipeline({
      text: stt.transcript,
      sourceLanguage: stt.languageCode,
      targetLanguage: "ta-IN",
    });
    assert.equal(tr.model, "mayura:v1");
    assert.equal(tr.text, "இன்று நான் கேரட் அல்வா செய்தேன்.");

    const tts = await sarvam.synthesizeSpeech({
      text: tr.text,
      languageCode: "ta-IN",
      gender: "male",
    });
    assert.equal(tts.speaker, "shubh_enhi_ads");
    assert.equal(tts.audioBuffer.toString(), "fake-ta-mp3");
    assert.equal(calls.length, 3);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.SARVAM_API_KEY;
    else process.env.SARVAM_API_KEY = prevKey;
  }
});

await test("mocked pipeline: English (en-IN) -> Hindi (hi-IN)", async () => {
  const prevKey = process.env.SARVAM_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.SARVAM_API_KEY = "test-mock-key";

  globalThis.fetch = async (url, init = {}) => {
    if (String(url).endsWith("/translate")) {
      const payload = JSON.parse(init.body);
      assert.equal(payload.model, "mayura:v1");
      assert.equal(payload.source_language_code, "en-IN");
      assert.equal(payload.target_language_code, "hi-IN");
      assert.equal(payload.mode, "classic-colloquial");
      assert.equal(payload.output_script, "spoken-form-in-native");
      assert.equal(payload.numerals_format, "native");
      return new Response(
        JSON.stringify({
          request_id: "req_tr_hi",
          translated_text: "आज शाम मैं घर आऊँगी।",
        }),
        { status: 200 }
      );
    }
    if (String(url).endsWith("/text-to-speech")) {
      const payload = JSON.parse(init.body);
      assert.equal(payload.model, "bulbul:v4-flash");
      assert.equal(payload.speaker, "ishita_en_social");
      assert.equal(payload.language_code, "hi-IN");
      return new Response(
        JSON.stringify({
          request_id: "req_tts_hi",
          audios: [Buffer.from("fake-hi-mp3").toString("base64")],
        }),
        { status: 200 }
      );
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  try {
    const tr = await sarvam.translateTextForPipeline({
      text: "I will come home this evening.",
      sourceLanguage: "en-IN",
      targetLanguage: "hi-IN",
      speakerGender: "Female",
    });
    assert.equal(tr.text, "आज शाम मैं घर आऊँगी।");
    const tts = await sarvam.synthesizeSpeech({
      text: tr.text,
      languageCode: "hi-IN",
      gender: "Female",
    });
    assert.equal(tts.speaker, "ishita_en_social");
    assert.equal(tts.audioBuffer.toString(), "fake-hi-mp3");
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.SARVAM_API_KEY;
    else process.env.SARVAM_API_KEY = prevKey;
  }
});

await test("mocked pipeline: source outside 11 languages uses sarvam-translate:v1 (no colloquial mode)", async () => {
  const prevKey = process.env.SARVAM_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.SARVAM_API_KEY = "test-mock-key";

  globalThis.fetch = async (url, init = {}) => {
    const payload = JSON.parse(init.body);
    assert.equal(payload.model, "sarvam-translate:v1");
    assert.equal(payload.source_language_code, "as-IN");
    assert.equal(payload.target_language_code, "hi-IN");
    assert.equal("mode" in payload, false, "must omit colloquial mode for sarvam-translate:v1");
    return new Response(
      JSON.stringify({
        request_id: "req_st_1",
        translated_text: "नमस्ते, आप कैसे हैं?",
      }),
      { status: 200 }
    );
  };

  try {
    const tr = await sarvam.translateTextForPipeline({
      text: "নমস্কাৰ, আপুনি কেনে আছে?",
      sourceLanguage: "as-IN",
      targetLanguage: "hi-IN",
    });
    assert.equal(tr.model, "sarvam-translate:v1");
    assert.equal(tr.text, "नमस्ते, आप कैसे हैं?");
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.SARVAM_API_KEY;
    else process.env.SARVAM_API_KEY = prevKey;
  }
});

await test("retries 429 and 5xx with backoff and throws with API error on exhaustion", async () => {
  const prevKey = process.env.SARVAM_API_KEY;
  const prevFetch = globalThis.fetch;
  let attempts = 0;
  process.env.SARVAM_API_KEY = "test-mock-key";

  globalThis.fetch = async () => {
    attempts += 1;
    if (attempts === 1) {
      return new Response(JSON.stringify({ error: { message: "rate limited" } }), {
        status: 429,
      });
    }
    return new Response(JSON.stringify({ error: { message: "upstream down" } }), {
      status: 500,
    });
  };

  try {
    await assert.rejects(
      () =>
        sarvam.translateTextForPipeline({
          text: "Hello",
          sourceLanguage: "en-IN",
          targetLanguage: "hi-IN",
        }),
      /upstream down/
    );
    assert.equal(attempts, 3, "expected 1 initial attempt + 2 retries");
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.SARVAM_API_KEY;
    else process.env.SARVAM_API_KEY = prevKey;
  }
});

await test("mocked fallback does NOT mask 403 invalid API key", async () => {
  const prevKey = process.env.SARVAM_API_KEY;
  const prevFetch = globalThis.fetch;
  let translateCalled = false;
  process.env.SARVAM_API_KEY = "bad-key";

  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/translate")) translateCalled = true;
    return new Response(JSON.stringify({ error: { message: "Invalid key" } }), { status: 403 });
  };

  try {
    await assert.rejects(
      () =>
        sarvam.rewriteWithFallback({
          text: "Hello Maa",
          targetLanguage: "hi-IN",
          style: "warm",
        }),
      /SARVAM_API_KEY/
    );
    assert.equal(translateCalled, false);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.SARVAM_API_KEY;
    else process.env.SARVAM_API_KEY = prevKey;
  }
});

await test("validates TTS pace and opus sample rate limits before calling Sarvam", async () => {
  const prevKey = process.env.SARVAM_API_KEY;
  process.env.SARVAM_API_KEY = "test-mock-key";
  try {
    await assert.rejects(
      () => sarvam.synthesizeSpeech({ text: "Hi", languageCode: "en-IN", pace: 2.5 }),
      /between 0.5 and 2.0/
    );
    await assert.rejects(
      () =>
        sarvam.synthesizeSpeech({
          text: "Hi",
          languageCode: "en-IN",
          outputCodec: "opus",
          sampleRate: 22050,
        }),
      /Opus output requires/
    );
  } finally {
    if (prevKey === undefined) delete process.env.SARVAM_API_KEY;
    else process.env.SARVAM_API_KEY = prevKey;
  }
});

if (hasSarvamKey()) {
  await test("LIVE Sarvam API calls (saaras:v4, mayura:v1, bulbul:v3)", async () => {
    const tr = await sarvam.translateTextForPipeline({
      text: "Hello! How are you today?",
      sourceLanguage: "en-IN",
      targetLanguage: "hi-IN",
    });
    assert.ok(tr.text.length > 0);
    const tts = await sarvam.synthesizeSpeech({
      text: tr.text,
      languageCode: "hi-IN",
      speaker: "shubh",
    });
    assert.ok(tts.audioBuffer.length > 100);
  });
} else {
  skip(
    "LIVE Sarvam API calls (saaras:v4, mayura:v1, bulbul:v3)",
    "SARVAM_API_KEY not set in .env.local"
  );
}

finish();
