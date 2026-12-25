# Pitaara

A mobile-first web app where family and friends share small moments by voice, text, or photo — sent now or kept for a weekly recap box — with each listener receiving them in their own language.

## Tech Stack

- **Framework:** Next.js (App Router, TypeScript, no `src/` directory)
- **Styling:** Tailwind CSS with centralized color tokens in `app/theme.css`
- **Backend / Auth / Storage:** Supabase
- **Speech & Translation (planned):** Sarvam AI (server-only via `lib/sarvam.ts`)

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and fill in your credentials:
   ```bash
   cp .env.example .env.local
   ```
3. Run `supabase/schema.sql` in your Supabase project's SQL Editor to create the tables and Row Level Security policies.
   - Direct chats are modeled as circles with `type = 'direct'` and two members, so no family circle is required.
4. Start the development server:
   ```bash
   npm run dev
   ```

## Changing Colors

All color tokens live in **`app/theme.css`**. Update a hex value there once and Tailwind utilities across the app update automatically.

## Security Notes

- `SARVAM_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are **server-only** secrets. Never prefix them with `NEXT_PUBLIC_`, import `lib/sarvam.ts` or `lib/supabase/admin.ts` in client components, or commit `.env.local` to Git.
