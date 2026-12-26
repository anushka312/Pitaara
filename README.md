# Pitaara

A mobile-first web app where family and friends share small moments by **voice, text, or photo** — sent right away or sealed inside a **weekly recap box** — with each listener receiving them in their own language, style, and speaking pace. A direct chat between two people needs no family circle.

## Tech Stack

- **Framework:** Next.js 16 (App Router, TypeScript, no `src/` directory)
- **Styling:** Tailwind CSS v4 with centralized colors in `app/theme.css`
- **Database, Auth & Private Storage:** Supabase (`@supabase/ssr`, `@supabase/supabase-js`)
- **Voice & Translation (server-only):** Sarvam AI (`saaras:v4`, `sarvam-105b`, `bulbul:v4-flash`)

## Environment Variables

Copy `.env.example` to `.env.local` and fill in your values (never commit `.env.local`):

```bash
cp .env.example .env.local
```

| Variable | Scope | Purpose |
| --- | --- | --- |
| `SARVAM_API_KEY` | **Server-only** | Sarvam AI API subscription key |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Supabase anon/publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only** | Used only inside server routes after auth + membership checks |

## Local Setup

1. **Install & run:**
   ```bash
   npm install
   npm run dev
   ```
2. **Supabase database:**
   - Open **SQL Editor** → paste `supabase/schema.sql` → **Run**.
   - Row Level Security is enabled on every table (`users`, `circles`, `circle_members`, `posts`, `translations`, `saves`) with `to authenticated` policies only (no public/anon policies).
3. **Supabase private storage:**
   - Open **Storage** → **New bucket** → name it **`pitaara-media`** → leave **Public bucket OFF** → **Create bucket**.
   - Voice clips, photos, and translated audio are served strictly via short-lived signed URLs (1 hour).
4. **Supabase Auth (Email + Google):**
   - **Authentication → Sign In / Providers → Email:** ON, **Confirm email** ON, minimum password length **8**.
   - **Authentication → Sign In / Providers → Google:** ON, paste Client ID & Client Secret from Google Cloud (`Web application` OAuth client with Supabase's `/auth/v1/callback` redirect URI).
   - **Authentication → URL Configuration:**
     - **Site URL:** `http://localhost:3000` (update to your Vercel URL after deploying)
     - **Redirect URLs:** add `http://localhost:3000/auth/callback` and `http://localhost:3000/auth/confirm`

## Deploying to Vercel

1. Push this repository to GitHub (never commit `.env.local`).
2. Go to [vercel.com](https://vercel.com) → **Add New → Project** → import `Pitaara`.
3. Under **Environment Variables**, add the 4 keys from `.env.example` (for **Production**, **Preview**, and **Development**).
4. Click **Deploy** and note your live domain (e.g. `https://your-pitaara.vercel.app`).
5. **Update Auth URLs after first deploy:**
   - **Supabase → Authentication → URL Configuration:**
     - Set **Site URL** to `https://your-pitaara.vercel.app`.
     - Add `https://your-pitaara.vercel.app/auth/callback` and `https://your-pitaara.vercel.app/auth/confirm` to **Redirect URLs**.
   - **Google Cloud → Google Auth platform → Clients → your Web client:**
     - Add `https://your-pitaara.vercel.app` to **Authorized JavaScript origins**.
     - *(Keep Supabase's `https://<project-ref>.supabase.co/auth/v1/callback` in **Authorized redirect URIs**.)*

## Changing Colors

All colors live in **`app/theme.css`**. Change a hex value there once and Tailwind utilities across the entire app update automatically.

## API Routes

| Route | Methods | Purpose |
| --- | --- | --- |
| `/api/auth/signup`, `/api/auth/login`, `/api/auth/logout` | `POST` | Email/password auth with friendly errors |
| `/api/auth/forgot-password`, `/api/auth/reset-password` | `POST` | Password recovery flow |
| `/auth/callback`, `/auth/confirm` | `GET` | OAuth, email confirmation, and reset redirects |
| `/api/me` | `GET`, `PATCH` | Read/update profile & onboarding preferences |
| `/api/circles` | `GET`, `POST`, `PATCH` | List/create `direct`/`family`/`friends` circles & creator recap schedule |
| `/api/circles/join` | `POST` | Join by invite code, accept invite, or invite by username |
| `/api/transcribe` | `POST` | Auth-protected `saaras:v4` (`codemix`, max 30s / 10 MB) |
| `/api/posts` | `GET`, `POST`, `PATCH` | List visible posts, create drafts (text/voice/photo), edit own drafts |
| `/api/posts/[id]/share` | `POST` | Share draft (schedules `release_at` for `recap` posts — no cron job) |
| `/api/posts/[id]/translation` | `GET`, `POST` | Lazy `sarvam-105b` rewrite + `bulbul:v4-flash` TTS cached in `translations` |
| `/api/recap` | `GET`, `POST` | Latest opened box (grouped per person) + creator `"Open now"` demo action |
| `/api/saves` | `GET`, `POST`, `DELETE` | List, save, and unsave moments |

## Security Notes

- `SARVAM_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are **server-only** (`import "server-only"` in `lib/sarvam.ts` and `lib/supabase/admin.ts`).
- Every API route verifies the logged-in user and circle membership.
- Drafts and unreleased recap posts (`release_at > now()`) are visible only to their sender.
- Passwords are managed solely by Supabase Auth — never stored in `public.users`.
