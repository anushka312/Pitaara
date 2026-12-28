-- Pitaara Database Schema (Supabase / PostgreSQL)
-- A direct chat is represented as a circle with type = 'direct' and two members,
-- so no family circle is required to share moments.
-- Never store passwords in public.users — Supabase Auth handles credentials.
-- Audio and photos live in private Supabase Storage buckets (accessed via short-lived signed URLs).

create extension if not exists pgcrypto;

-- 1. Users
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  auth_id uuid unique not null references auth.users(id) on delete cascade,
  username text unique not null,
  name text not null,
  age integer check (age is null or age > 0),
  gender text,
  phone text,
  photo_path text,
  language text not null default 'en-IN',
  style text not null default 'warm',
  speech_pace numeric(3, 2) not null default 1.00 check (speech_pace between 0.50 and 2.00),
  voice_id text,
  voice_consent_at timestamptz
);

-- Safe upgrade if public.users already exists from an earlier run
alter table public.users add column if not exists gender text;

-- 2. Circles (family, friends, or direct chat of two)
create table if not exists public.circles (
  id uuid primary key default gen_random_uuid(),
  name text,
  type text not null check (type in ('family', 'friends', 'direct')),
  invite_code text unique not null,
  created_by uuid references public.users(id) on delete set null,
  recap_day text not null default 'sunday' check (
    recap_day in ('sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday')
  ),
  recap_time time not null default '18:00:00',
  timezone text not null default 'Asia/Kolkata'
);

-- Safe upgrade if public.circles already exists from an earlier run
alter table public.circles
  add column if not exists recap_day text not null default 'sunday' check (
    recap_day in ('sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday')
  ),
  add column if not exists recap_time time not null default '18:00:00',
  add column if not exists timezone text not null default 'Asia/Kolkata';

-- 3. Circle members
create table if not exists public.circle_members (
  circle_id uuid not null references public.circles(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  role text not null default 'member',
  status text not null default 'invited' check (status in ('invited', 'joined')),
  joined_at timestamptz,
  primary key (circle_id, user_id)
);

-- 4. Posts (voice or text moments, optional photo, sent now or queued for weekly recap)
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles(id) on delete cascade,
  sender_id uuid not null references public.users(id) on delete cascade,
  reply_to uuid references public.posts(id) on delete set null,
  kind text not null check (kind in ('voice', 'text')),
  audio_path text,
  photo_path text,
  original_text text,
  original_language text,
  delivery text not null default 'now' check (delivery in ('now', 'recap')),
  release_at timestamptz,
  status text not null default 'draft' check (status in ('draft', 'shared')),
  translation_status text not null default 'none' check (
    translation_status in ('none', 'processing', 'ready', 'unavailable')
  ),
  translation_error text,
  created_at timestamptz not null default now()
);

-- Safe upgrade if public.posts already exists from an earlier run
alter table public.posts
  add column if not exists translation_status text not null default 'none' check (
    translation_status in ('none', 'processing', 'ready', 'unavailable')
  ),
  add column if not exists translation_error text;

-- 5. Translations (unique per post, language, style, and speech_pace)
create table if not exists public.translations (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  language text not null,
  style text not null default 'classic-colloquial',
  speech_pace numeric(3, 2) not null default 1.00 check (speech_pace between 0.50 and 2.00),
  speaker text,
  sender_gender text,
  text text,
  audio_path text,
  unique (post_id, language, style, speech_pace)
);

-- Safe upgrade if public.translations already exists from an earlier run
alter table public.translations
  add column if not exists speaker text,
  add column if not exists sender_gender text;

-- 6. Saves (bookmarks kept by a user)
create table if not exists public.saves (
  user_id uuid not null references public.users(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

-- Helpful indexes
create index if not exists idx_circle_members_user_id on public.circle_members(user_id);
create index if not exists idx_posts_circle_created_at on public.posts(circle_id, created_at desc);
create index if not exists idx_posts_recap_release on public.posts(delivery, release_at) where status = 'shared';
create index if not exists idx_translations_post_id on public.translations(post_id);
create index if not exists idx_translations_post_language on public.translations(post_id, language);
create index if not exists idx_saves_user_id on public.saves(user_id, created_at desc);

-- Helper functions for non-recursive RLS checks
create or replace function public.current_app_user_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.users where auth_id = auth.uid() limit 1;
$$;

create or replace function public.is_circle_member(target_circle_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.circle_members cm
    where cm.circle_id = target_circle_id
      and cm.user_id = public.current_app_user_id()
      and cm.status = 'joined'
  );
$$;

-- Enable Row Level Security on every table (no public/anon policies)
alter table public.users enable row level security;
alter table public.circles enable row level security;
alter table public.circle_members enable row level security;
alter table public.posts enable row level security;
alter table public.translations enable row level security;
alter table public.saves enable row level security;

-- Drop old policies so this file can be safely re-run in the Supabase SQL Editor
drop policy if exists "Users can view self and circle peers" on public.users;
drop policy if exists "Users can insert own profile" on public.users;
drop policy if exists "Users can update own profile" on public.users;
drop policy if exists "Members can view their circles" on public.circles;
drop policy if exists "Users can create circles" on public.circles;
drop policy if exists "Creators can update circles" on public.circles;
drop policy if exists "Members can view circle membership" on public.circle_members;
drop policy if exists "Creators or self can insert membership" on public.circle_members;
drop policy if exists "Users can update own membership" on public.circle_members;
drop policy if exists "Members can view shared posts and senders view own drafts" on public.posts;
drop policy if exists "Members can create own posts" on public.posts;
drop policy if exists "Senders can update own posts" on public.posts;
drop policy if exists "Senders can delete own posts" on public.posts;
drop policy if exists "Users can view translations for visible posts" on public.translations;
drop policy if exists "Users manage own saves" on public.saves;

-- Users: authenticated users read self or circle peers; insert/update own row.
create policy "Users can view self and circle peers"
  on public.users for select
  to authenticated
  using (
    auth_id = auth.uid()
    or exists (
      select 1
      from public.circle_members cm_self
      join public.circle_members cm_peer on cm_peer.circle_id = cm_self.circle_id
      where cm_self.user_id = public.current_app_user_id()
        and cm_self.status = 'joined'
        and cm_peer.user_id = public.users.id
    )
  );

create policy "Users can insert own profile"
  on public.users for insert
  to authenticated
  with check (auth_id = auth.uid());

create policy "Users can update own profile"
  on public.users for update
  to authenticated
  using (auth_id = auth.uid())
  with check (auth_id = auth.uid());

-- Circles: joined members (or creator) can view; authenticated creators can insert/update.
create policy "Members can view their circles"
  on public.circles for select
  to authenticated
  using (
    created_by = public.current_app_user_id()
    or public.is_circle_member(id)
  );

create policy "Users can create circles"
  on public.circles for insert
  to authenticated
  with check (created_by = public.current_app_user_id());

create policy "Creators can update circles"
  on public.circles for update
  to authenticated
  using (created_by = public.current_app_user_id())
  with check (created_by = public.current_app_user_id());

-- Circle members: visible to joined members of the circle or the invited user.
create policy "Members can view circle membership"
  on public.circle_members for select
  to authenticated
  using (
    user_id = public.current_app_user_id()
    or public.is_circle_member(circle_id)
  );

create policy "Creators or self can insert membership"
  on public.circle_members for insert
  to authenticated
  with check (
    user_id = public.current_app_user_id()
    or exists (
      select 1 from public.circles c
      where c.id = circle_id and c.created_by = public.current_app_user_id()
    )
  );

create policy "Users can update own membership"
  on public.circle_members for update
  to authenticated
  using (user_id = public.current_app_user_id())
  with check (user_id = public.current_app_user_id());

-- Posts: senders see their drafts; joined members see released shared posts only.
create policy "Members can view shared posts and senders view own drafts"
  on public.posts for select
  to authenticated
  using (
    sender_id = public.current_app_user_id()
    or (
      public.is_circle_member(circle_id)
      and status = 'shared'
      and (release_at is null or release_at <= now())
    )
  );

create policy "Members can create own posts"
  on public.posts for insert
  to authenticated
  with check (
    sender_id = public.current_app_user_id()
    and public.is_circle_member(circle_id)
  );

create policy "Senders can update own posts"
  on public.posts for update
  to authenticated
  using (sender_id = public.current_app_user_id() and status = 'draft')
  with check (
    sender_id = public.current_app_user_id()
    and status = 'draft'
    and public.is_circle_member(circle_id)
  );

create policy "Senders can delete own posts"
  on public.posts for delete
  to authenticated
  using (sender_id = public.current_app_user_id());

-- Translations: readable only by authenticated users allowed to view the parent post.
-- Inserts/updates happen through server routes using the service role key.
create policy "Users can view translations for visible posts"
  on public.translations for select
  to authenticated
  using (
    exists (
      select 1 from public.posts p
      where p.id = post_id
        and (
          p.sender_id = public.current_app_user_id()
          or (
            public.is_circle_member(p.circle_id)
            and p.status = 'shared'
            and (p.release_at is null or p.release_at <= now())
          )
        )
    )
  );

-- Saves: strictly scoped to the owning authenticated user.
create policy "Users manage own saves"
  on public.saves for all
  to authenticated
  using (user_id = public.current_app_user_id())
  with check (user_id = public.current_app_user_id());

-- Enforce case-insensitive uniqueness on usernames (prevents "Priya" vs "priya")
create unique index if not exists idx_users_username_lower
  on public.users (lower(username));

-- Private storage bucket for voice clips, photos, profile photos, and translated audio.
-- Always keep public = false; files are served via short-lived signed URLs from server routes.
insert into storage.buckets (id, name, public)
values ('pitaara-media', 'pitaara-media', false)
on conflict (id) do update set public = false;

-- Required grants for authenticated users and server-side service_role routes
grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on table
  public.users,
  public.circles,
  public.circle_members,
  public.posts,
  public.translations,
  public.saves
to authenticated, service_role;

grant execute on function public.current_app_user_id() to authenticated, service_role;
grant execute on function public.is_circle_member(uuid) to authenticated, service_role;
