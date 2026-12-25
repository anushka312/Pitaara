-- Pitaara Database Schema (Supabase / PostgreSQL)
-- A direct chat is represented as a circle with type = 'direct' and two members,
-- so no family circle is required to share moments.

create extension if not exists pgcrypto;

-- 1. Users
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  auth_id uuid unique not null references auth.users(id) on delete cascade,
  username text unique not null,
  name text not null,
  age integer check (age is null or age > 0),
  phone text,
  photo_path text,
  language text not null default 'en',
  style text not null default 'warm',
  speech_pace numeric(3, 2) not null default 1.00 check (speech_pace between 0.50 and 2.00),
  voice_id text,
  voice_consent_at timestamptz
);

-- 2. Circles (family, friends, or direct chat of two)
create table if not exists public.circles (
  id uuid primary key default gen_random_uuid(),
  name text,
  type text not null check (type in ('family', 'friends', 'direct')),
  invite_code text unique not null,
  created_by uuid references public.users(id) on delete set null
);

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
  created_at timestamptz not null default now()
);

-- 5. Translations (localized text and audio per listener preference)
create table if not exists public.translations (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  language text not null,
  style text not null default 'warm',
  speech_pace numeric(3, 2) not null default 1.00 check (speech_pace between 0.50 and 2.00),
  text text,
  audio_path text,
  unique (post_id, language, style, speech_pace)
);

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

-- Enable Row Level Security on every table
alter table public.users enable row level security;
alter table public.circles enable row level security;
alter table public.circle_members enable row level security;
alter table public.posts enable row level security;
alter table public.translations enable row level security;
alter table public.saves enable row level security;

-- Basic RLS policies
-- Users: read own row or members sharing a circle; insert/update own row.
create policy "Users can view self and circle peers"
  on public.users for select
  using (
    auth_id = auth.uid()
    or exists (
      select 1
      from public.circle_members cm_self
      join public.circle_members cm_peer on cm_peer.circle_id = cm_self.circle_id
      where cm_self.user_id = public.current_app_user_id()
        and cm_peer.user_id = public.users.id
    )
  );

create policy "Users can insert own profile"
  on public.users for insert
  with check (auth_id = auth.uid());

create policy "Users can update own profile"
  on public.users for update
  using (auth_id = auth.uid())
  with check (auth_id = auth.uid());

-- Circles: joined members can view; authenticated creators can create.
create policy "Members can view their circles"
  on public.circles for select
  using (
    created_by = public.current_app_user_id()
    or public.is_circle_member(id)
  );

create policy "Users can create circles"
  on public.circles for insert
  with check (created_by = public.current_app_user_id());

create policy "Creators can update circles"
  on public.circles for update
  using (created_by = public.current_app_user_id())
  with check (created_by = public.current_app_user_id());

-- Circle members: visible to members of the circle or the invited user.
create policy "Members can view circle membership"
  on public.circle_members for select
  using (
    user_id = public.current_app_user_id()
    or public.is_circle_member(circle_id)
  );

create policy "Creators or self can insert membership"
  on public.circle_members for insert
  with check (
    user_id = public.current_app_user_id()
    or exists (
      select 1 from public.circles c
      where c.id = circle_id and c.created_by = public.current_app_user_id()
    )
  );

create policy "Users can update own membership"
  on public.circle_members for update
  using (user_id = public.current_app_user_id())
  with check (user_id = public.current_app_user_id());

-- Posts: senders see their drafts; joined members see released shared posts.
create policy "Members can view shared posts and senders view own drafts"
  on public.posts for select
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
  with check (
    sender_id = public.current_app_user_id()
    and public.is_circle_member(circle_id)
  );

create policy "Senders can update own posts"
  on public.posts for update
  using (sender_id = public.current_app_user_id())
  with check (sender_id = public.current_app_user_id());

create policy "Senders can delete own posts"
  on public.posts for delete
  using (sender_id = public.current_app_user_id());

-- Translations: readable by anyone allowed to view the parent post.
create policy "Users can view translations for visible posts"
  on public.translations for select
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

-- Saves: strictly scoped to the owning user.
create policy "Users manage own saves"
  on public.saves for all
  using (user_id = public.current_app_user_id())
  with check (user_id = public.current_app_user_id());
