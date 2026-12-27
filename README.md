# Pitaara

A mobile-first web app where family and friends share small moments by **voice, text, or photo** — sent right away or sealed inside a **weekly box (Pitaara)** — with each listener receiving them in their own language, style, and speaking speed. A direct chat between two people needs no family circle.

## Tech Stack

- **Framework:** Next.js 16 (App Router, TypeScript, no `src/` directory)
- **Styling:** Tailwind CSS v4 (`app/theme.css`)
- **Database, Auth & Private Storage:** Supabase (`@supabase/ssr`, `@supabase/supabase-js`)
- **Voice & Translation (server-only):** Sarvam AI (`saaras:v4`, `sarvam-105b`, `mayura:v1` fallback, `bulbul:v4-flash`)

---

## Step 1: Environment Variables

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

---

## Step 2: Supabase Setup (Database + Private Storage)

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New query**, paste the full contents of **`supabase/schema.sql`**, and click **Run**.
   - Creates all 6 tables (`users`, `circles`, `circle_members`, `posts`, `translations`, `saves`).
   - Enables **Row Level Security (RLS)** on every table with `to authenticated` policies only.
   - Automatically creates the **private** `pitaara-media` Storage bucket (`public = false`).
3. Double-check in **Storage → pitaara-media**: the bucket must stay **Private** (never toggle Public ON). Voice clips, photos, profile photos, and generated audio are served strictly via 1-hour signed URLs.

---

## Step 3: Email + Google Login Setup

### Email / Password (with Confirmation & Reset)
1. In Supabase go to **Authentication → Sign In / Providers → Email**.
2. Turn **Email** ON, turn **Confirm email** ON, and set minimum password length to **8**.
3. Go to **Authentication → URL Configuration**:
   - **Site URL:** `http://localhost:3000` (update to your Vercel URL after deploying).
   - **Redirect URLs:** add:
     - `http://localhost:3000/auth/callback`
     - `http://localhost:3000/auth/confirm`
4. Optional: if you customize Supabase email templates to use `token_hash`, point them to `/auth/confirm?token_hash={{ .TokenHash }}&type=email` (or `type=recovery` for reset).

### Google Login
1. Go to [Google Cloud Console](https://console.cloud.google.com) → **Google Auth platform** (or APIs & Services → Credentials).
2. Create an **OAuth Client ID** of type **Web application**.
3. Under **Authorized JavaScript origins**, add `http://localhost:3000` (and later your Vercel URL).
4. Under **Authorized redirect URIs**, paste your Supabase callback URL:
   ```
   https://<YOUR-PROJECT-REF>.supabase.co/auth/v1/callback
   ```
5. Copy the **Client ID** and **Client Secret**.
6. In Supabase go to **Authentication → Sign In / Providers → Google**, turn it **ON**, paste both values, and click **Save**.

---

## Step 4: Run Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

---

## Step 5: Deploy to Vercel

1. Push this repo to GitHub (never commit `.env.local`).
2. Go to [vercel.com](https://vercel.com) → **Add New → Project** → import `Pitaara`.
3. Under **Environment Variables**, add the 4 variables from `.env.example` for Production, Preview, and Development.
4. Click **Deploy** and copy your live URL (e.g. `https://your-pitaara.vercel.app`).
5. Update callback URLs:
   - **Supabase → Authentication → URL Configuration:**
     - **Site URL:** `https://your-pitaara.vercel.app`
     - **Redirect URLs:** add `https://your-pitaara.vercel.app/auth/callback` and `https://your-pitaara.vercel.app/auth/confirm`
   - **Google Cloud → your Web OAuth client:**
     - Add `https://your-pitaara.vercel.app` to **Authorized JavaScript origins**.

---

## Testing Each Stage

Each stage has its own test script that verifies logic/contracts offline and automatically runs live API checks if your keys/server are configured:

```bash
npm run test:stage1   # Voice flow: saaras:v4, sarvam-105b, mayura:v1 fallback, bulbul:v4-flash
npm run test:stage2   # Login, errors, open-redirect protection, profile validation
npm run test:stage3   # Circles, invite codes, timezone math
npm run test:stage4   # Posts, storage path security, upload limits, draft→share, saves
npm run test:stage5   # Weekly recap gating (no cron), grouping, creator "Open now"
npm run test:all      # Run all 5 stages in order
```

For live checks against your local server, start `npm run dev` and run with `TEST_BASE_URL=http://localhost:3000`.

---

## Docs

- **`docs/sarvam-notes.md`** — Verified endpoints, fields, limits, and `bulbul:v4-flash` voices from Sarvam docs (Dec 2026).
- **`docs/api.md`** — Full request and response examples for every API route.

## Security Summary

- `SARVAM_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are strictly server-only (`import "server-only"`).
- RLS is enabled on all 6 tables with `to authenticated` policies only; client updates on `posts` are restricted to own drafts in joined circles.
- Every API route validates login, onboarding profile, UUIDs, file types/sizes, and circle membership.
- Caller-supplied storage paths in JSON `POST /api/posts` are blocked unless scoped to `posts/<circle_id>/<user_id>/` (no `..` traversal).
- Drafts and unreleased recap posts (`release_at > now()`) stay hidden from other members without any cron job.
