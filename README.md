# Pitaara

> *Good things spill out.*

**Pitaara** is a mobile-first web app where family and friends share everyday moments by **voice, text, or photo** — either sent right away in a chat or sealed as **parchis** (handwritten paper slips) inside a **weekly memory box** that opens together on schedule. Each listener reads and hears every moment in their own language, at a comfortable pace.

A direct 1:1 chat between two people works on its own — no family group required.

---

## What the App Does

### Core Concepts

- **Parchis (paper slips):** Every moment you drop into the weekly box appears as a slightly tilted, color-coded paper slip in the sender's color. Before the scheduled opening time, boxes stay **sealed** — you see how many moments are waiting, never unreleased content.
- **Instant chat vs. Weekly Box (Pitaara):** When you record or write a moment, choose to **Send now** (directly to a person or group chat) or **Put in Pitaara** (sealed until the circle's recap day and time — defaults to Sunday 18:00 `Asia/Kolkata`).
- **Everyone hears it in their own language:** Voice notes are transcribed, rewritten into clear, friendly language (removing jargon/short forms while preserving names, dates, and feelings), translated into each listener's preferred Indian language, and read back aloud — with a **Slower (0.75×)** playback toggle and **live sentence highlighting** synced to the audio.
- **No-cron weekly reveal:** When it's time to open the box, the Pitaara reveals everyone's moments grouped by person (`Box` → `Opening` → `Inside` → `Moment` → `End`). Circle creators also have an **Open now (demo)** button for testing or early reveals.
- **Saved moments & quick calls:** Bookmark favorite photos and voice notes into **Saved moments** (filterable by `All`, `Photos`, or `Voice`), and jump straight to a phone call (`tel:`) from Home, People, Moment, and End screens when a contact has a phone number saved.

### Supported Languages

Users can choose their preferred translation language (UI labels support **English** and **Hindi**):

`en-IN` (English), `hi-IN` (Hindi), `bn-IN` (Bengali), `gu-IN` (Gujarati), `kn-IN` (Kannada), `ml-IN` (Malayalam), `mr-IN` (Marathi), `od-IN` (Odia), `pa-IN` (Punjabi), `ta-IN` (Tamil), `te-IN` (Telugu).

### User Flows & Screens

The frontend is designed as a centered **390px mobile-first app** with a warm peach-to-cream wash (`#FFD29A → #FFE9CC → #FFFAF3`), dark amber recording/opening stages (`#8A3A0C → #351503`), chunky pressable primary buttons (`#B8430A → #C75000`), and the real Pitaara logo (`public/logo.png`).

| Flow | Routes / Views |
| --- | --- |
| **Welcome & Auth** | `/` (Welcome), `/login` (Email + Google + Signup), `/forgot-password`, `/reset-password`, `/onboarding` |
| **Invites** | `/join/[code]` (accept invite link on `#FEFACA` card), `/add-friend` (add by `@username`) |
| **Home & Recording** | `/home` (weekly box hero with tilted parchis, recent messages, catch-up call nudges), Recording modal (dark screen, 19-bar live Web Audio waveform, `0:30` cap, upload audio/photo, or type instead), `/record` (manual upload form), `/record/check` (review & edit transcript + photo), `/send` (choose people/groups + delivery mode), `/reply` |
| **People & Chats** | `/people` (`Friends` / `Groups` segmented toggle + pending invites), `/people/create-group` (type, recap day/time, members), `/chat/[circleId]` (direct & group chat bubbles, group box banner, photo/text/voice composer) |
| **Weekly Recap (Pitaara)** | `/recap` and `/pitaara` (`Box` → `Opening` → `Inside` → `Moment` player with synced sentence highlight & `Language / Original / Slower` toggle → `End` summary with call shortcuts) |
| **Saved, Settings & States** | `/saved` (`All / Photos / Voice` + photo grid), `/settings` (inline profile editor, language toggle, saved moments, app states, log out), `/states` (UI reference for loading, mic blocked, empty box, offline, and error states) |

**Typography & Accessibility:**
- Fonts loaded via `next/font/google`: **Bricolage Grotesque** / **Baloo 2** (headings), **Figtree** / **Noto Sans Devanagari** (body & Hindi), **Kalam** (parchi titles).
- High-visibility `#2563EB` focus rings (`:focus-visible`) and full `@media (prefers-reduced-motion: reduce)` support.

---

## Technical Side

### Tech Stack

| Layer | Technology |
| --- | --- |
| **Framework** | Next.js 16 (App Router, Turbopack, TypeScript, no `src/` directory) |
| **UI & Styling** | React 19, Tailwind CSS v4 (`app/theme.css`, `app/globals.css`), `next/font/google` |
| **Database, Auth & Storage** | Supabase (`@supabase/ssr`, `@supabase/supabase-js`) with Postgres RLS & private Storage |
| **Voice & Translation AI** | Sarvam AI (server-only via `import "server-only"`) |
| **Testing** | Node.js stage test scripts (`scripts/test-stage-1-voice.mjs` – `test-stage-5-recap.mjs`) |
| **Linting** | ESLint 9 (`eslint-config-next`) |

### Architecture & Sarvam AI Pipeline

All AI calls and privileged Supabase writes stay strictly on the server inside Next.js Route Handlers:

```mermaid
flowchart LR
  Client["Mobile Web UI (390px)"] -->|Audio <= 30s| Transcribe["POST /api/transcribe"]
  Transcribe -->|saaras:v4 codemix| STT["Sarvam STT"]
  STT -->|Transcript + language| Client

  Client -->|Draft / Share| Posts["POST /api/posts & /share"]
  Posts --> DB[("Supabase Postgres (RLS) + Private Storage")]

  Client -->|Translate / Listen| Translate["GET /api/posts/[id]/translation"]
  Translate -->|Check cache| DB
  Translate -->|1. Rewrite & translate| LLM["sarvam-105b"]
  LLM -.->|Fallback on non-auth failure| Mayura["mayura:v1"]
  LLM --> TTS["bulbul:v4-flash TTS"]
  Mayura --> TTS
  TTS -->|Save & sign 1h URL| DB
  DB -->|Text + signed audio URL| Client
```

1. **Speech-to-Text (`saaras:v4`, `codemix` mode):** Transcribes voice notes (up to 30s / 10 MB) and detects the spoken language.
2. **Rewrite & Translate (`sarvam-105b`):** Simplifies jargon and shorthand while keeping names, dates, and feelings intact, adapting to the listener's language and style.
3. **Translation Fallback (`mayura:v1`):** Automatically triggers if `sarvam-105b` fails (without masking `401`/`403` invalid API key errors), splitting long inputs into `<= 1000`-character chunks.
4. **Text-to-Speech (`bulbul:v4-flash`):** Generates spoken audio matching the target language, gender-appropriate speaker, and pace.
5. **Caching:** Translations and generated audio are stored in the `translations` table and private `pitaara-media` bucket so repeated plays don't re-call Sarvam.

### Project Structure

```text
app/
  api/                   # Server-only route handlers (auth, circles, me, posts, recap, saves, transcribe)
  auth/                  # OAuth callback & email confirmation handlers
  add-friend/            # Add a person by @username
  chat/[circleId]/       # Direct & group chats
  forgot-password/       # Request password reset email
  home/                  # Main home feed & hero Pitaara card
  join/[code]/           # Invite link landing page
  login/                 # Email + Google login / signup
  onboarding/            # Initial profile & language setup
  people/                # Friends/Groups tabs & create-group page
  pitaara/ & recap/      # Weekly box, opening, inside, moment player & end screens
  record/ & record/check # Manual upload & transcript review screens
  reply/                 # Reply screen
  reset-password/        # Set new password from email link
  saved/                 # Saved moments gallery & list
  send/                  # Recipient & delivery mode picker
  settings/              # Profile editing, language toggle, log out
  states/                # App states showcase
components/              # Shared UI (Parchi, BigButton, BottomNav, AudioPlayer, MomentPlayer, etc.)
docs/                    # API reference (api.md) and Sarvam model notes (sarvam-notes.md)
lib/                     # Server/client helpers (sarvam.ts, auth/, supabase/, circles.ts, storage.ts, validation.ts, format.ts, i18n.ts, recorder.ts)
public/                  # Static assets including real logo (logo.png)
scripts/                 # 5-stage offline + optional live test suite
supabase/schema.sql      # Complete Postgres schema, RLS policies & private Storage bucket
```

### Database Schema (Supabase Postgres)

Defined in `supabase/schema.sql`, with **Row Level Security (RLS)** enabled on all 6 tables (`to authenticated` policies only):

- `users` — User profile, unique `username`, optional `age`/`gender`/`phone`, `language`, and private `photo_path`.
- `circles` — `direct` (max 2 members), `family`, or `friends` groups with `invite_code`, `recap_day`, `recap_time`, `timezone`, and creator ownership.
- `circle_members` — Membership join table with `role` and `status` (`invited` | `joined`).
- `posts` — Voice/text/photo moments with `delivery` (`now` | `recap`), `status` (`draft` | `shared`), `release_at`, optional `reply_to`, and private media paths.
- `translations` — Cached per-post rewritten/translated text, target language, style, pace, and generated TTS audio path.
- `saves` — Bookmarked moments per user.
- **Storage bucket:** `pitaara-media` (`public = false`). All voice clips, photos, profile avatars, and TTS audio are served strictly via **1-hour signed URLs**.

**How Weekly Recap works without a cron job:** Each `recap` post receives a computed `release_at` timestamp (the circle's next scheduled recap day/time in its timezone, e.g. Sunday 18:00 IST). Queries simply gate visibility by comparing `release_at <= now()` — sealed posts remain completely invisible to other members until release.

### API Routes

| Group | Endpoint | Purpose |
| --- | --- | --- |
| **Auth** | `POST /api/auth/signup`, `/login`, `/logout`, `/forgot-password`, `/reset-password` | Email/password auth, confirmation & recovery |
| **Profile** | `GET`, `PATCH /api/me` | Fetch/update current profile, photo & language |
| **Circles** | `GET`, `POST /api/circles`, `POST /api/circles/join` | List/create direct chats & groups; accept invites or join via code |
| **Voice** | `POST /api/transcribe` | Server-side Sarvam `saaras:v4` transcription |
| **Posts** | `GET`, `POST`, `PATCH /api/posts`, `POST /api/posts/[id]/share` | Draft-first moments, edit drafts, share to chat or weekly box |
| **Translation** | `GET /api/posts/[id]/translation` | Cached or freshly generated rewrite + translation + TTS audio |
| **Recap** | `GET`, `POST /api/recap` | Sealed waiting counts, released moments grouped by sender, creator early open |
| **Saves** | `GET`, `POST`, `DELETE /api/saves` | List, save, and unsave moments |

See `docs/api.md` for full request/response examples and `docs/sarvam-notes.md` for verified Sarvam endpoints, limits, and speaker lists.

---

## Security Summary

- `SARVAM_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are strictly server-only (`import "server-only"`).
- RLS is enabled on all 6 tables with `to authenticated` policies only; client updates on `posts` are restricted to own drafts in joined circles.
- Every API route validates login, onboarding profile, UUIDs, file types/sizes, and circle membership.
- Caller-supplied storage paths in JSON `POST /api/posts` are blocked unless scoped to `posts/<circle_id>/<user_id>/` (no `..` traversal).
- Open-redirect protection is enforced on auth `next` parameters via `safeNextPath`.
- Drafts and unreleased recap posts (`release_at > now()`) stay hidden from other members with zero content leakage.

---

## Getting Started

### 1. Environment Variables

Copy `.env.example` to `.env.local` (never commit `.env.local` to Git):

```bash
cp .env.example .env.local
```

| Variable | Scope | Where to find it |
| --- | --- | --- |
| `SARVAM_API_KEY` | **Server-only** | Sarvam Dashboard → API Keys |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase → Project Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Supabase → Project Settings → API → `anon` / publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only** | Supabase → Project Settings → API → `service_role` key |

### 2. Supabase Setup (Database + Private Storage)

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New query**, paste the full contents of **`supabase/schema.sql`**, and click **Run**.
   - Creates all 6 tables (`users`, `circles`, `circle_members`, `posts`, `translations`, `saves`).
   - Enables **Row Level Security (RLS)** on every table with `to authenticated` policies only.
   - Automatically creates the **private** `pitaara-media` Storage bucket (`public = false`).
3. Verify in **Storage → pitaara-media** that the bucket stays **Private**.

### 3. Authentication Setup (Email + Google)

#### Email / Password
1. In Supabase go to **Authentication → Sign In / Providers → Email**.
2. Turn **Email** ON, turn **Confirm email** ON, and set minimum password length to **8**.
3. Go to **Authentication → URL Configuration**:
   - **Site URL:** `http://localhost:3000` (update to your Vercel URL after deploying).
   - **Redirect URLs:** add `http://localhost:3000/auth/callback` and `http://localhost:3000/auth/confirm`.
4. Optional: if customizing Supabase email templates to use `token_hash`, point them to `/auth/confirm?token_hash={{ .TokenHash }}&type=email` (or `type=recovery` for password resets).

#### Google Login
1. Go to [Google Cloud Console](https://console.cloud.google.com) → **Google Auth platform** (or APIs & Services → Credentials).
2. Create an **OAuth Client ID** of type **Web application**.
3. Under **Authorized JavaScript origins**, add `http://localhost:3000` (and later your Vercel URL).
4. Under **Authorized redirect URIs**, add:
   ```text
   https://<YOUR-PROJECT-REF>.supabase.co/auth/v1/callback
   ```
5. In Supabase go to **Authentication → Sign In / Providers → Google**, turn it **ON**, paste your Client ID and Client Secret, and click **Save**.

### 4. Run Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### 5. Deploy to Vercel

1. Push this repository to GitHub (never commit `.env.local`).
2. In [vercel.com](https://vercel.com), click **Add New → Project** and import `Pitaara`.
3. Add all 4 variables from `.env.example` under **Environment Variables** for Production, Preview, and Development.
4. Click **Deploy** and copy your live URL (e.g. `https://your-pitaara.vercel.app`).
5. Update callback URLs:
   - **Supabase → Authentication → URL Configuration:** update **Site URL** and add `https://your-pitaara.vercel.app/auth/callback` and `https://your-pitaara.vercel.app/auth/confirm`.
   - **Google Cloud → Web OAuth client:** add `https://your-pitaara.vercel.app` to **Authorized JavaScript origins**.

---

## Scripts & Testing

```bash
npm run build         # Production Next.js build + TypeScript check
npm run lint          # ESLint check
npm run test:stage1   # Voice flow: saaras:v4, sarvam-105b, mayura:v1 fallback, bulbul:v4-flash
npm run test:stage2   # Login, friendly errors, open-redirect protection, profile validation
npm run test:stage3   # Circles, invite codes, timezone math
npm run test:stage4   # Posts, storage path security, upload limits, draft->share, saves
npm run test:stage5   # Weekly recap gating (no cron), grouping, creator "Open now"
npm run test:all      # Run all 5 stages in order
```

Tests run offline against unit/contract checks and automatically execute live checks when `.env.local` keys are set. For live HTTP route checks, start `npm run dev` and pass `TEST_BASE_URL=http://localhost:3000`.
