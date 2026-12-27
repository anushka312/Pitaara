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
  assert.equal(helpers.SARVAM_STT_MODE, "codemix");
  assert.equal(helpers.SARVAM_LLM_MODEL, "sarvam-105b");
  assert.equal(helpers.SARVAM_TRANSLATE_FALLBACK_MODEL, "mayura:v1");
  assert.equal(helpers.SARVAM_TTS_MODEL, "bulbul:v4-flash");
  assert.equal(helpers.MAX_AUDIO_DURATION_SECONDS, 30);
  assert.equal(helpers.MAX_MAYURA_INPUT_CHARS, 1000);
  assert.equal(helpers.MAX_TTS_TEXT_CHARS, 2500);
});

await test("rewrite system prompt covers jargon, short forms, names/dates/feelings, and no additions", () => {
  const prompt = helpers.buildRewriteSystemPrompt("hi-IN", "warm");
  assert.match(prompt, /Hindi \(hi-IN\)/);
  assert.match(prompt, /warm/);
  assert.match(prompt, /jargon/i);
  assert.match(prompt, /short forms/i);
  assert.match(prompt, /names, dates/i);
  assert.match(prompt, /feelings/i);
  assert.match(prompt, /Add NOTHING/i);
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

await test("picks verified bulbul:v4-flash speakers by language and gender", () => {
  assert.equal(helpers.pickDefaultSpeaker("hi-IN", null, "female"), "roopa_hi_companion");
  assert.equal(helpers.pickDefaultSpeaker("hi-IN", null, "male"), "shubh_hi_customer");
  assert.equal(helpers.pickDefaultSpeaker("en-IN", null, "female"), "sanchita_en_companion");
  assert.equal(helpers.pickDefaultSpeaker("en-IN", null, "male"), "dev_en_conversational");
  assert.equal(helpers.pickDefaultSpeaker("od-IN", null, "female"), "ipsita_or_customer");
  assert.equal(helpers.pickDefaultSpeaker("bn-IN", null, null), "shubh_enhi_companion");
  assert.equal(helpers.pickDefaultSpeaker("hi-IN", "Ishita_HI_Ads", "male"), "ishita_hi_ads");
});

await test("maps listener style to valid mayura:v1 modes", () => {
  assert.equal(helpers.mapStyleToMayuraMode("respectful"), "formal");
  assert.equal(helpers.mapStyleToMayuraMode("casual"), "code-mixed");
  assert.equal(helpers.mapStyleToMayuraMode("warm"), "modern-colloquial");
  assert.equal(helpers.mapStyleToMayuraMode("simple"), "modern-colloquial");
});

await test("mocked pipeline: saaras:v4 STT -> sarvam-105b /v2 -> bulbul:v4-flash TTS", async () => {
  const prevKey = process.env.SARVAM_API_KEY;
  const prevFetch = globalThis.fetch;
  const calls = [];
  process.env.SARVAM_API_KEY = "test-mock-key";

  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url).endsWith("/speech-to-text")) {
      assert.equal(init.headers["api-subscription-key"], "test-mock-key");
      assert.equal(init.body.get("model"), "saaras:v4");
      assert.equal(init.body.get("mode"), "codemix");
      assert.equal(init.body.get("language_code"), "unknown");
      return new Response(
        JSON.stringify({
          request_id: "req_stt_1",
          transcript: "Kal mera WFH hai",
          language_code: "hi-IN",
          language_probability: 0.91,
        }),
        { status: 200 }
      );
    }
    if (String(url).endsWith("/v2/chat/completions")) {
      const payload = JSON.parse(init.body);
      assert.equal(payload.model, "sarvam-105b");
      assert.equal(payload.reasoning_effort, null);
      assert.equal(payload.max_tokens, 1024);
      return new Response(
        JSON.stringify({
          id: "chat_1",
          model: "sarvam-105b",
          choices: [{ message: { content: "कल मैं घर से काम कर रही हूँ।" } }],
        }),
        { status: 200 }
      );
    }
    if (String(url).endsWith("/text-to-speech")) {
      const payload = JSON.parse(init.body);
      assert.equal(payload.model, "bulbul:v4-flash");
      assert.equal(payload.language_code, "hi-IN");
      assert.equal(payload.speaker, "roopa_hi_companion");
      assert.equal(payload.pace, 0.9);
      return new Response(
        JSON.stringify({
          request_id: "req_tts_1",
          audios: [Buffer.from("fake-mp3-bytes").toString("base64")],
        }),
        { status: 200 }
      );
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  try {
    const file = new File([Buffer.from("RIFFfakewav")], "note.wav", { type: "audio/wav" });
    const stt = await sarvam.transcribeAudio({ file });
    assert.equal(stt.transcript, "Kal mera WFH hai");

    const rewrite = await sarvam.rewriteWithFallback({
      text: stt.transcript,
      targetLanguage: "hi-IN",
      style: "warm",
      sourceLanguage: stt.languageCode,
    });
    assert.equal(rewrite.model, "sarvam-105b");
    assert.equal(rewrite.usedFallback, false);

    const tts = await sarvam.synthesizeSpeech({
      text: rewrite.text,
      languageCode: "hi-IN",
      pace: 0.9,
      gender: "female",
    });
    assert.equal(tts.audioBuffer.toString(), "fake-mp3-bytes");
    assert.equal(calls.length, 3);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.SARVAM_API_KEY;
    else process.env.SARVAM_API_KEY = prevKey;
  }
});

await test("mocked fallback: sarvam-105b 500 triggers mayura:v1 on /translate", async () => {
  const prevKey = process.env.SARVAM_API_KEY;
  const prevFetch = globalThis.fetch;
  const hitUrls = [];
  process.env.SARVAM_API_KEY = "test-mock-key";

  globalThis.fetch = async (url, init = {}) => {
    hitUrls.push(String(url));
    if (String(url).endsWith("/v2/chat/completions")) {
      return new Response(JSON.stringify({ error: { message: "boom" } }), { status: 500 });
    }
    if (String(url).endsWith("/translate")) {
      const payload = JSON.parse(init.body);
      assert.equal(payload.model, "mayura:v1");
      assert.equal(payload.target_language_code, "hi-IN");
      assert.equal(payload.speaker_gender, "Female");
      return new Response(
        JSON.stringify({
          request_id: "req_mayura_1",
          translated_text: "कल मेरी छुट्टी है।",
          source_language_code: "en-IN",
        }),
        { status: 200 }
      );
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  try {
    const result = await sarvam.rewriteWithFallback({
      text: "Tomorrow is my holiday.",
      targetLanguage: "hi-IN",
      style: "warm",
      sourceLanguage: "en-IN",
      speakerGender: "Female",
    });
    assert.equal(result.model, "mayura:v1");
    assert.equal(result.usedFallback, true);
    assert.equal(result.text, "कल मेरी छुट्टी है।");
    assert.deepEqual(hitUrls, [
      "https://api.sarvam.ai/v2/chat/completions",
      "https://api.sarvam.ai/translate",
    ]);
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
  await test("LIVE Sarvam: sarvam-105b rewrite + bulbul:v4-flash TTS", async () => {
    const rewrite = await sarvam.rewriteWithFallback({
      text: "Hey Maa, my standup got pushed to 4pm tmrw so I'll call after dinner. Miss you!",
      targetLanguage: "hi-IN",
      style: "warm",
      sourceLanguage: "en-IN",
    });
    assert.ok(rewrite.text.length > 0);
    const tts = await sarvam.synthesizeSpeech({
      text: rewrite.text,
      languageCode: "hi-IN",
      pace: 0.9,
      gender: "female",
      outputCodec: "mp3",
      sampleRate: 24000,
    });
    assert.ok(tts.audioBuffer.length > 500);
  });
} else {
  skip("LIVE Sarvam API calls (saaras:v4, sarvam-105b, mayura:v1, bulbul:v4-flash)", "SARVAM_API_KEY not set in .env.local");
}

finish();
