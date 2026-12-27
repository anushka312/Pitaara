# Sarvam AI API Notes (Verified Dec 2026)

Verified directly from [docs.sarvam.ai](https://docs.sarvam.ai) before updating Pitaara's voice pipeline. Do **not** guess endpoints, parameter names, limits, or `bulbul:v4-flash` speaker IDs.

- Base URL: `https://api.sarvam.ai`
- Auth header (all endpoints): `api-subscription-key: <SARVAM_API_KEY>` (**server-only**)
  - Chat Completions V2 also accepts `Authorization: Bearer <key>` for OpenAI SDK compatibility.
- Error format: JSON `{ "error": { "message": "...", "code": "...", "request_id": "..." } }` (deprecated/unsupported models on STT may return HTTP `400` with `{ "detail": "..." }`). Auth failures return `403` (`invalid_api_key_error`), not `401`. Overloads return `503`; rate limits return `429`.

---

## 1. Speech-to-Text (`saaras:v4`, `codemix`)

Source: [Speech-to-text REST API](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/rest-api), [Saaras model](https://docs.sarvam.ai/api/api-guides-tutorials/models/saaras), [Language codes](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/how-to/specify-language-codes)

- **Endpoint:** `POST https://api.sarvam.ai/speech-to-text` (`multipart/form-data`)
  - **Do not** set `Content-Type: application/json` when uploading FormData; let `fetch` attach the multipart boundary.
  - Legacy `/speech-to-text-translate` (`saaras:v2.5`) and `saarika:v2.5` are **deprecated**. Use `saaras:v4` on `/speech-to-text`.
- **Max duration:** **30 seconds** per sync REST request (use Batch API for longer clips).
- **Supported formats:** WAV, MP3, AAC, FLAC, OGG/Opus, M4A/MP4, AIFF, AMR, WMA, WebM. Recommended: mono, 16 kHz (8 kHz telephony supported).
- **Key form fields:**
  - `file` (required): audio file object (non-empty).
  - `model`: `"saaras:v4"` (default & recommended). Supports 22 Indian languages + Indian/Global English.
  - `mode`: `"transcribe"` | `"translate"` | `"verbatim"` | `"translit"` | `"codemix"`.
    - Pitaara uses **`codemix`**: Indic words in native script, English words kept in Latin script.
  - `language_code` (optional): BCP-47 code or **`"unknown"`** (or omit) to auto-detect.
  - `keyterms` (optional, `saaras:v4` only): up to 50 terms, 64 chars each.
- **Response (`200`):**
  ```json
  {
    "request_id": "20241115_12345678-1234-5678-1234-567812345678",
    "transcript": "नमस्ते, आप कैसे हैं?",
    "language_code": "hi-IN",
    "language_probability": 1.0
  }
  ```
  - `language_probability` (0–1) is returned only when the language is auto-detected.
- **Supported STT language codes (23 + `unknown`):**
  `unknown`, `hi-IN`, `bn-IN`, `kn-IN`, `ml-IN`, `mr-IN`, `od-IN`, `pa-IN`, `ta-IN`, `te-IN`, `en-IN`, `gu-IN`, `as-IN`, `ur-IN`, `ne-IN`, `kok-IN`, `ks-IN`, `sd-IN`, `sa-IN`, `sat-IN`, `mni-IN`, `brx-IN`, `mai-IN`, `doi-IN`.

---

## 2. Chat Completions (`sarvam-105b`)

Source: [Chat completions](https://docs.sarvam.ai/api/token-factory/chat-completions), [Sarvam-105B](https://docs.sarvam.ai/api/token-factory/models/sarvam-105b), [Chat Completion V2 API Reference](https://docs.sarvam.ai/api-reference/chat/chat-completions-v2)

- **Endpoint:** **`POST https://api.sarvam.ai/v2/chat/completions`** (recommended for all new integrations).
  - `POST /v1/chat/completions` is **legacy** (serves only `sarvam-105b` and `sarvam-105b-conversations`).
  - `Sarvam-M` (24B) and `Sarvam-30B` are **deprecated**.
- **Models:**
  - `sarvam-105b` — flagship model, 128K context, hybrid thinking mode (reasoning **on** by default at `low`; disable with `reasoning_effort: null` per Chat Completions docs so short rewrites don't spend tokens on `reasoning_content`).
  - `sarvam-105b-conversations` — 32K context, reasoning always off, tuned for real-time dialogue.
  - Note: model IDs are **case-sensitive** (unknown ID returns `404 not_found_error`).
- **Key request parameters:**
  - `model`: `"sarvam-105b"`
  - `messages`: array of `{ role: "system" | "user" | "assistant", content: string }`
  - `reasoning_effort`: `null` (disable thinking) | `"low"` | `"medium"` | `"high"`.
    - Wait/note: one docs table (`Open-weight models`) also mentions `"none"`, while the `Chat completions` and `Sarvam-105B` docs specify `reasoning_effort: null` (JS/cURL) / `None` (Python) for `sarvam-105b`. Pitaara sends `reasoning_effort: null` and sets `max_tokens: 1024`.
  - `temperature`: 0–2 (default `1.0` with reasoning on, `0.6` with reasoning off). Pitaara uses `0.3` for faithful rewrites.
  - `max_tokens`: explicitly set on V2! (On V2, omitting `max_tokens` on `sarvam-105b` lets generation run to the context limit.)
  - `n`: must be `1` or omitted (`n > 1` returns `400`).
  - `stop`: up to 4 sequences on `sarvam-105b`.
- **Response (`200`):**
  ```json
  {
    "id": "chatcmpl-abc123",
    "object": "chat.completion",
    "created": 1699000000,
    "model": "sarvam-105b",
    "choices": [
      {
        "index": 0,
        "message": { "role": "assistant", "content": "..." },
        "finish_reason": "stop"
      }
    ],
    "usage": { "prompt_tokens": 15, "completion_tokens": 25, "total_tokens": 40 }
  }
  ```

---

## 3. Text Translation Fallback (`mayura:v1`)

Source: [Translate text API Reference](https://docs.sarvam.ai/api-reference/text/translate-text), [Mayura model](https://docs.sarvam.ai/api/api-guides-tutorials/models/mayura), [Text translation guide](https://docs.sarvam.ai/api/api-guides-tutorials/text-processing/translation)

- **Endpoint:** `POST https://api.sarvam.ai/translate` (`application/json`)
- **Role in Pitaara:** **Fallback only**, used when `sarvam-105b` rewrite fails or returns an empty response.
- **Max input length:** **1,000 characters** per request for `mayura:v1` (2,000 for `sarvam-translate:v1`). Pitaara splits longer text on sentence boundaries into chunks of ≤ 1,000 characters before calling Mayura.
- **Languages (11 + `auto` for source):**
  `bn-IN`, `en-IN`, `gu-IN`, `hi-IN`, `kn-IN`, `ml-IN`, `mr-IN`, `od-IN`, `pa-IN`, `ta-IN`, `te-IN` (plus `"auto"` for `source_language_code`).
- **Key request parameters:**
  - `input` (required, string, ≤ 1,000 chars for `mayura:v1`)
  - `source_language_code` (required, BCP-47 or `"auto"`)
  - `target_language_code` (required, BCP-47)
  - `model`: `"mayura:v1"` (default on `/translate`)
  - `mode`: `"formal"` (default) | `"classic-colloquial"` | `"modern-colloquial"` | `"code-mixed"`
    - Pitaara maps listener styles: `respectful` → `"formal"`, `casual` → `"code-mixed"`, `warm` / `simple` → `"modern-colloquial"`.
  - `speaker_gender` (optional): `"Male"` | `"Female"` (capitalized!).
  - `output_script` (optional): `null` (default, no transliteration) | `"roman"` | `"fully-native"` | `"spoken-form-in-native"`.
  - `numerals_format` (optional): `"international"` (default, `0-9`) | `"native"`.
- **Response (`200`):**
  ```json
  {
    "request_id": "20250101_0a1b2c3d-1234-5678-9abc-def012345678",
    "translated_text": "नमस्ते, आप कैसे हैं?",
    "source_language_code": "en-IN"
  }
  ```

---

## 4. Text-to-Speech (`bulbul:v4-flash`)

Source: [TTS REST API](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/rest-api), [Voices](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/voices), [Best practices (`bulbul:v4-flash`)](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/best-practices)

- **Endpoint:** `POST https://api.sarvam.ai/text-to-speech` (`application/json`)
- **Max text length:** **2,500 characters** per REST request (3,500 for HTTP streaming).
- **Important:** Omitting `model` routes to `bulbul:v3`! Always pass `"model": "bulbul:v4-flash"` explicitly.
- **Speaker rules:**
  - `bulbul:v4-flash` uses lowercase persona IDs (`<name>_<language>_<style>`), **not** short `bulbul:v3` names like `shubh` or `priya` (those return `400` on `v4-flash`).
  - Default if omitted: `shubh_enhi_ads`. Always pass `speaker` explicitly.
  - Note: **Odia** speaker IDs use the tag `or`, while `language_code` is `od-IN`.
  - `en-US` is **not** accepted; use `en-IN`.
- **Supported TTS languages (11):**
  `hi-IN`, `bn-IN`, `ta-IN`, `te-IN`, `gu-IN`, `kn-IN`, `ml-IN`, `mr-IN`, `pa-IN`, `od-IN`, `en-IN`.
- **Key request parameters:**
  - `text` (required, 1–2,500 chars; write Indic words in native script, English words in Latin script).
  - `language_code` (required, one of the 11 codes above).
  - `model`: `"bulbul:v4-flash"`.
  - `speaker`: valid `bulbul:v4-flash` persona ID.
  - `pace`: `0.5`–`2.0` (default `1.0`).
  - `pitch`: `-0.5`–`0.5` (default `0.0`).
  - `loudness`: `0.1`–`2.5` (default `1.0`).
  - `temperature`: `0.01`–`1.0` (default `0.6`).
  - `speech_sample_rate`: `8000`, `16000`, `22050` (default), `24000`, `32000`, `44100`, `48000`.
  - `output_audio_codec`: `"wav"` (default), `"mp3"`, `"aac"`, `"flac"`, `"linear16"`, `"mulaw"`, `"alaw"`, `"opus"`.
    - Note: `opus` fails with `400` at `22050` Hz; use `8000`, `16000`, `24000`, or `48000`.
  - `enable_preprocessing`: boolean (default `false`; Pitaara sets `true` to normalize numbers, dates, currency, and mixed script).
  - `dict_id` (optional): pronunciation dictionary ID (`p_xxxxxxxx`).
  - Unknown request fields are silently ignored.
  - SSML is **not** supported; punctuation controls pauses.
- **Response (`200`):**
  ```json
  {
    "request_id": "20241115_12345678-1234-5678-1234-567812345678",
    "audios": ["<base64-encoded-audio>"]
  }
  ```
  - Decode `audios[0]` from base64 before saving/uploading; never write the raw base64 string as binary audio.

### Verified `bulbul:v4-flash` speaker IDs from docs

Only IDs explicitly listed in Sarvam's Voices / Best Practices docs are used in Pitaara:

| Language | Code | Verified Speaker IDs used as defaults | Notes |
| --- | --- | --- | --- |
| English (India) | `en-IN` | `sanchita_en_companion` (female), `dev_en_conversational` (male), `aparna_en_companion` | Featured / best practices |
| Hindi | `hi-IN` | `roopa_hi_companion` (female), `shubh_hi_customer` (male), `aparna_hi_customer` | Featured / best practices |
| Hinglish / default fallback | — | `shubh_enhi_companion` (male), `ishita_enhi_companion` (female), `shalini_enhi_companion` | Featured companion voices |
| Gujarati | `gu-IN` | `pooja_gu_conversational` | Listed in v4 migration table |
| Malayalam | `ml-IN` | `sreejith_ml_customer` | Listed in v4 rollout checklist |
| Marathi | `mr-IN` | `neha_mr_narration` (female), `soham_mr_narration` (male) | Listed in v4 migration table |
| Odia | `od-IN` | `ipsita_or_customer` | Note `or` tag in ID, `od-IN` in `language_code` |
| Punjabi | `pa-IN` | `anand_pa_customer` | Listed in v4 migration table |
| Tamil | `ta-IN` | `gokul_ta_narration`, `vijay_ta_narration` | Listed in v4 migration table |
| Telugu | `te-IN` | `kavitha_te_conversation`, `pooja_te_conversation` | Listed in v4 migration table |
| Bengali | `bn-IN` | *(falls back to `shubh_enhi_companion` until chosen on Voices page)* | Full roster is paginated in UI |
| Kannada | `kn-IN` | *(falls back to `shubh_enhi_companion` until chosen on Voices page)* | Full roster is paginated in UI |
