# Pitaara Backend API Reference

All routes live under the Next.js App Router (`app/api/**` and `app/auth/**`).

- **Auth model:** Cookie-based Supabase Auth sessions refreshed by `proxy.ts`.
  - Unauthenticated calls to protected API routes return `401 Unauthorized`.
  - Logged-in users who haven't finished onboarding (`public.users` row missing) receive `403 Forbidden` (`Please finish onboarding first.`).
  - Circle membership is checked on every request (`status = 'joined'`).
- **Private files:** Stored in the private `pitaara-media` bucket and returned as short-lived signed URLs (`1 hour`).
- **Secrets:** `SARVAM_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are **server-only**.
- **UUID validation:** Invalid UUIDs return `400 Bad Request` cleanly instead of `500`.

---

## Stage 1 — Voice Flow (Sarvam AI)

### `POST /api/transcribe`
Transcribes a short voice clip (≤ 30 seconds, ≤ 10 MB) using **`saaras:v4`** in **`codemix`** mode.

- **Auth:** Required (`401` if logged out).
- **Content-Type:** `multipart/form-data`
- **Fields:**
  - `file` (required): WAV, MP3, M4A, AAC, OGG, OPUS, FLAC, MP4, AIFF, AMR, WMA, or WebM.
  - `language_code` (optional): BCP-47 code or `"unknown"` (default, auto-detect).
  - `duration_seconds` (optional): positive number ≤ `30` (WAV duration is also parsed from header on the server).
  - `keyterms` (optional): comma-separated or repeated fields (up to 50 terms, 64 chars each) to bias recognition toward family names/places.

**Response (`200`):**
```json
{
  "transcript": "कल office में big presentation है, wish me luck!",
  "language_code": "hi-IN",
  "language_probability": 0.94,
  "request_id": "20261227_..."
}
```

**Errors:** `400` (empty/unsupported/over 30s), `401`, `402` (Sarvam credits), `403` (invalid key), `413` (> 10 MB), `429` (rate limit).

---

### `GET /api/posts/[id]/translation` and `POST /api/posts/[id]/translation`
Lazy, cached rewrite + speech synthesis for a visible post:
1. Checks `public.translations` cache for `(post_id, language, style, speech_pace)`.
   - If found with text **and** audio, reuses it immediately (`cached: true`).
   - If found with text but `audio_path` is `null` (earlier upload failed), retries **only** TTS and updates the row.
2. On first open, calls **`sarvam-105b`** (`POST /v2/chat/completions`) to rewrite straight into the listener's language and style (explains office/college jargon, expands short forms, preserves names/dates/feelings, adds nothing).
3. If `sarvam-105b` fails (timeout/5xx/empty content), falls back to **`mayura:v1`** (`POST /translate`, chunked to ≤ 1,000 chars per request). Auth/credit/validation errors (`400`/`402`/`403`) are not masked.
4. Synthesizes speech with **`bulbul:v4-flash`** (`POST /text-to-speech`) at the listener's `speech_pace` (0.5–2.0) and verified speaker voice, saves audio to private Storage, caches the row, and returns a short-lived signed `audio_url`.

- **Auth:** Required + sender OR joined circle member of a shared, released post.
- **Optional overrides** (query params on `GET` or JSON body on `POST`):
  ```json
  {
    "language": "hi-IN",
    "style": "warm",
    "speech_pace": 0.9
  }
  ```

**Response (`201` on first generate, `200` on cache hit):**
```json
{
  "translation": {
    "id": "uuid",
    "post_id": "uuid",
    "language": "hi-IN",
    "style": "warm",
    "speech_pace": 0.9,
    "text": "कल ऑफिस में एक बड़ी प्रस्तुति है, मेरे लिए दुआ करना!",
    "audio_path": "translations/<post_id>/hi-in_warm_0.90.mp3",
    "audio_url": "https://...signed-url..."
  },
  "cached": false,
  "model": "sarvam-105b",
  "used_fallback": false,
  "speaker": "roopa_hi_companion",
  "warning": null
}
```

---

## Stage 2 — Login & Profile

### `POST /api/auth/signup`
Creates an email/password account (confirmation link sent to `/auth/callback`).

**Request:**
```json
{ "email": "asha@example.com", "password": "strongpassword123", "next": "/join/ABCD2345" }
```
**Response (`200`):**
```json
{
  "ok": true,
  "needs_confirmation": true,
  "message": "Almost there! We sent a confirmation link to your email. Open it to verify your account, then log in."
}
```

### `POST /api/auth/login`
**Request:**
```json
{ "email": "asha@example.com", "password": "strongpassword123", "next": "/home" }
```
**Response (`200`):** `{ "ok": true, "redirect_to": "/home" }` (or `/onboarding` if no profile yet).

### `POST /api/auth/logout`
**Response (`200`):** `{ "ok": true, "redirect_to": "/login" }`

### `POST /api/auth/forgot-password`
Always returns a generic message so callers cannot probe which emails exist.

**Request:** `{ "email": "asha@example.com" }`  
**Response (`200`):**
```json
{ "ok": true, "message": "If an account exists for that email, we sent a password reset link. Please check your inbox and spam folder." }
```

### `POST /api/auth/reset-password`
Requires active recovery session (established via `/auth/callback?next=/reset-password` or `/auth/confirm`).

**Request:** `{ "password": "newpassword123", "confirmPassword": "newpassword123" }`  
**Response (`200`):** `{ "ok": true, "message": "Your password has been updated.", "redirect_to": "/home" }`

### `GET /auth/callback` and `GET /auth/confirm`
- `/auth/callback`: exchanges PKCE `code` from Google OAuth, email confirmation, or password reset.
- `/auth/confirm`: verifies `token_hash` + `type` (`email`, `signup`, `recovery`, `email_change`) for custom Supabase email templates.
- Both validate `next` via `safeNextPath()` to block open redirects.

### `GET /api/me`
Returns the current Auth user and `public.users` profile (with short-lived signed `photo_url`).

**Response (`200`):**
```json
{
  "auth_user": { "id": "auth-uuid", "email": "asha@example.com", "provider": "google" },
  "profile": {
    "id": "user-uuid",
    "username": "asha_k",
    "name": "Asha",
    "gender": "Female",
    "language": "hi-IN",
    "style": "warm",
    "speech_pace": 0.9,
    "photo_path": "profiles/auth-uuid/photo.jpg",
    "photo_url": "https://...signed-url..."
  },
  "needs_onboarding": false
}
```

### `PATCH /api/me`
Creates (onboarding) or updates the user's profile. Accepts either `application/json` or `multipart/form-data` (to upload a `photo`, max 5 MB JPG/PNG/WebP/GIF).

- Pass `remove_photo: true` (or `"true"`) to clear `photo_path`.
- Fields: `name`, `username` (`^[a-z0-9_]{3,30}$`), `age` (1–120), `gender`, `phone`, `language` (11 TTS/translation codes), `style`, `speech_pace` (0.5–2.0), `voice_id`, `photo`.

**Response (`201` on create, `200` on update):**
```json
{
  "profile": { "...": "...", "photo_url": "https://...signed-url..." },
  "warning": null
}
```

---

## Stage 3 — Circles

### `GET /api/circles`
Lists all `direct`, `family`, and `friends` circles the user belongs to (or is invited to), including `invite_url` and signed member `photo_url`s.

**Response (`200`):**
```json
{
  "circles": [
    {
      "id": "circle-uuid",
      "name": "Family",
      "type": "family",
      "invite_code": "K7P2M9WX",
      "invite_url": "https://your-app.vercel.app/join/K7P2M9WX",
      "created_by": "user-uuid",
      "recap_day": "sunday",
      "recap_time": "18:00:00",
      "timezone": "Asia/Kolkata",
      "my_role": "creator",
      "my_status": "joined",
      "is_creator": true,
      "members": [
        { "user_id": "user-uuid", "username": "asha_k", "name": "Asha", "photo_path": null, "photo_url": null, "role": "creator", "status": "joined", "joined_at": "..." }
      ]
    }
  ]
}
```

### `POST /api/circles`
Creates a circle (defaults: `recap_day: "sunday"`, `recap_time: "18:00:00"`, `timezone: "Asia/Kolkata"`).

- **Direct chat (2 people, no family needed; returns existing direct circle if pair already exists):**
  ```json
  { "type": "direct", "username": "ravi_k" }
  ```
- **Family or Friends circle:**
  ```json
  {
    "type": "family",
    "name": "Ghar",
    "usernames": ["maa", "papa"],
    "recap_day": "sunday",
    "recap_time": "18:00",
    "timezone": "Asia/Kolkata"
  }
  ```

**Response (`201` on create, `200` if existing direct chat):**
```json
{
  "circle": { "id": "circle-uuid", "type": "family", "invite_code": "K7P2M9WX", "...": "..." },
  "invited_usernames": ["maa"],
  "missing_usernames": ["papa"]
}
```

### `PATCH /api/circles`
Creator-only update for circle `name` (non-direct) and/or `recap_day`, `recap_time`, `timezone`. Applies to newly shared recap posts.

**Request:**
```json
{ "circle_id": "circle-uuid", "recap_day": "saturday", "recap_time": "20:00", "timezone": "Asia/Kolkata" }
```

### `POST /api/circles/join`
Supports 3 flows:
1. Join by invite code: `{ "invite_code": "K7P2M9WX" }`
2. Accept pending invite: `{ "circle_id": "circle-uuid" }`
3. Invite a friend by username (joined member of non-direct circle): `{ "circle_id": "circle-uuid", "username": "didi" }`

---

## Stage 4 — Posts, Replies & Saved Moments

### `GET /api/posts?circle_id=<uuid>&order=asc|desc`
Returns visible posts (own drafts/sealed posts + circle members' shared & released posts) with fresh signed `audio_url`, `photo_url`, and `sender.photo_url`.

### `POST /api/posts`
Creates a **draft** post (`status = "draft"` always). Supports `application/json` or `multipart/form-data`.
- Caller-supplied `audio_path` / `photo_path` (JSON mode) are strictly validated to live under `posts/<circle_id>/<user_id>/` with no `..` traversal.
- Uploads: audio ≤ 10 MB, photo ≤ 5 MB (JPG/PNG/WebP/GIF).
- Voice replies: include `reply_to: "<post-uuid>"` (must be in the same circle and visible to the caller).

**Response (`201`):**
```json
{
  "post": {
    "id": "post-uuid",
    "circle_id": "circle-uuid",
    "sender_id": "user-uuid",
    "reply_to": null,
    "kind": "voice",
    "delivery": "recap",
    "status": "draft",
    "release_at": null,
    "audio_url": "https://...signed-url...",
    "photo_url": null
  },
  "warning": null
}
```

### `PATCH /api/posts`
Edits the sender's own **draft** (`original_text`, `original_language`, `delivery`). Shared posts cannot be edited.

### `POST /api/posts/[id]/share`
Shares the sender's own draft:
- `delivery: "now"` → `status: "shared"`, `release_at: null` (visible right away).
- `delivery: "recap"` → `status: "shared"`, `release_at: <next recap slot in circle timezone>` (hidden from everyone else until `release_at <= now()`, **no cron job**).

**Response (`200`):**
```json
{ "post": { "id": "post-uuid", "status": "shared", "release_at": "2027-01-03T12:30:00.000Z" }, "scheduled_for": "2027-01-03T12:30:00.000Z" }
```

### `GET /api/saves`, `POST /api/saves`, `DELETE /api/saves?post_id=<uuid>`
Lists, saves (`{ "post_id": "..." }`), or removes saved moments after checking the caller still has access.

---

## Stage 5 — Weekly Recap Box (No Cron)

### `GET /api/recap?circle_id=<uuid>`
Returns the latest opened recap box (`release_at <= now()`), grouped **one group per person**, plus sealed box counts (never unreleased contents!).

**Response (`200`):**
```json
{
  "opened_at": "2026-12-27T12:30:00.000Z",
  "circle_id": null,
  "groups": [
    {
      "sender": { "id": "user-uuid", "name": "Asha", "username": "asha_k" },
      "posts": [ { "id": "post-uuid", "original_text": "...", "audio_url": "..." } ]
    }
  ],
  "circles": [
    {
      "id": "circle-uuid",
      "name": "Ghar",
      "type": "family",
      "recap_day": "sunday",
      "recap_time": "18:00:00",
      "timezone": "Asia/Kolkata",
      "is_creator": true,
      "waiting_count": 3,
      "next_release_at": "2027-01-03T12:30:00.000Z",
      "last_opened_at": "2026-12-27T12:30:00.000Z"
    }
  ]
}
```

### `POST /api/recap`
Creator-only demo button (**"Open now"**): sets `release_at = now()` on all sealed shared recap posts in that circle so they open immediately.

**Request:** `{ "circle_id": "circle-uuid" }`  
**Response (`200`):**
```json
{ "ok": true, "opened_count": 3, "opened_at": "2026-12-27T18:35:00.000Z", "message": "Opened 3 moments!" }
```
