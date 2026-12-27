"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import {
  ChevronRightIcon,
  ClockIcon,
  MicIcon,
  PlayIcon,
  SparkleIcon,
  UsersIcon,
} from "@/components/Icons";
import { Message } from "@/components/Message";
import { AvatarCircle, OpenBoxArt, PitaaraLogo } from "@/components/PitaaraArt";
import { useI18n } from "@/components/I18nProvider";
import { formatRecapShort } from "@/lib/format";

interface CircleMember {
  user_id: string;
  name: string;
  photo_url?: string | null;
}

interface CircleItem {
  id: string;
  name: string | null;
  type: "direct" | "family" | "friends";
  my_status: "invited" | "joined";
  recap_day: string;
  recap_time: string;
  members: CircleMember[];
}

interface PostItem {
  id: string;
  circle_id: string;
  original_text: string | null;
  audio_url: string | null;
  sender: { id: string; name: string; username: string; photo_url?: string | null } | null;
  circle: { id: string; name: string | null; type: string } | null;
}

interface RecapCircleSummary {
  id: string;
  name: string | null;
  type: string;
  recap_day: string;
  recap_time: string;
  waiting_count: number;
}

const GROUP_CARD_TINTS = [
  "bg-gradient-to-br from-[#FFF1F5] to-[#FCE2EB] border-[#F3C8D7]",
  "bg-gradient-to-br from-[#F2F7E7] to-[#E2EDD0] border-[#CBDDAF]",
  "bg-gradient-to-br from-[#FFF5DE] to-[#FDE7BA] border-[#F4D391]",
  "bg-gradient-to-br from-[#EEF4FD] to-[#DDE8FA] border-[#C2D5F3]",
];

export function HomeFeedClient({
  userName,
  myUserId,
}: {
  userName: string;
  myUserId: string;
}) {
  const { t } = useI18n();
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [circles, setCircles] = useState<CircleItem[]>([]);
  const [recapCircles, setRecapCircles] = useState<RecapCircleSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [postsRes, circlesRes, recapRes] = await Promise.all([
          fetch("/api/posts"),
          fetch("/api/circles"),
          fetch("/api/recap"),
        ]);

        const [postsData, circlesData, recapData] = await Promise.all([
          postsRes.json() as Promise<{ posts?: PostItem[]; error?: string }>,
          circlesRes.json() as Promise<{ circles?: CircleItem[]; error?: string }>,
          recapRes.json() as Promise<{ circles?: RecapCircleSummary[]; error?: string }>,
        ]);

        if (!postsRes.ok) {
          setError(postsData.error ?? t.errorGeneric);
          return;
        }
        setPosts(postsData.posts ?? []);
        setCircles((circlesData.circles ?? []).filter((c) => c.my_status === "joined"));
        setRecapCircles(recapData.circles ?? []);
      } catch {
        setError(t.errorGeneric);
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [t.errorGeneric]);

  const featuredRecap =
    recapCircles.find((c) => c.waiting_count > 0) ??
    recapCircles.find((c) => c.type !== "direct") ??
    recapCircles[0] ??
    null;

  const featuredCircle = featuredRecap
    ? circles.find((c) => c.id === featuredRecap.id) ?? null
    : null;

  const groupCircles = circles.filter((c) => c.type !== "direct");
  const totalWaiting = recapCircles.reduce((sum, c) => sum + c.waiting_count, 0);
  const firstName = userName?.trim().split(/\s+/)[0] || userName;

  return (
    <div className="space-y-7 animate-pitaara-fade-up">
      {/* Editorial Top Header */}
      <header className="flex items-center justify-between gap-3 pt-1">
        <div className="min-w-0">
          <div className="mb-0.5 flex items-center gap-2">
            <PitaaraLogo size="sm" />
          </div>
          <h1 className="truncate font-title text-[1.95rem] font-extrabold leading-[1.08] tracking-[-0.03em] text-ink">
            {t.namaste}, {firstName}
          </h1>
        </div>
        <Link
          href="/settings"
          aria-label={t.navSettings}
          className="shrink-0 rounded-full p-0.5 transition hover:scale-105 active:scale-95"
        >
          <AvatarCircle
            name={userName}
            size="md"
            className="ring-2 ring-white shadow-md"
          />
        </Link>
      </header>

      {error ? <Message tone="error">{error}</Message> : null}

      {/* Hero Weekly Pitaara Showcase Card */}
      <Link
        href={featuredRecap ? `/recap?circle_id=${featuredRecap.id}` : "/recap"}
        className="pitaara-hero-box group relative block overflow-hidden rounded-[34px] px-5 pt-5 pb-5 transition-all duration-250 hover:-translate-y-0.5 active:scale-[0.985]"
      >
        {/* Subtle decorative soft shapes */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 -right-10 h-36 w-36 rounded-full bg-white/25 blur-xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-12 -left-8 h-32 w-32 rounded-full bg-[#E67E17]/20 blur-xl"
        />

        <div className="relative z-10 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/75 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#6B3B00] backdrop-blur-sm">
            <SparkleIcon className="h-3.5 w-3.5 text-plum" />
            <span>{t.thisWeeksPitaara}</span>
          </span>
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/65 text-[#4E2C00] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:bg-white">
            <ChevronRightIcon className="h-4 w-4 stroke-[2.4]" />
          </span>
        </div>

        <div className="relative z-10 my-1 flex flex-col items-center text-center">
          <OpenBoxArt
            stage="full"
            className="mx-auto h-40 w-44 drop-shadow-[0_14px_18px_rgba(92,48,0,0.16)] transition-transform duration-300 group-hover:-translate-y-1 group-hover:scale-[1.03]"
          />

          {featuredRecap ? (
            <>
              <h2 className="font-title text-[1.7rem] font-extrabold leading-tight tracking-[-0.03em] text-[#2D1700]">
                {featuredRecap.name || featuredRecap.type}
              </h2>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                <span className="inline-flex items-center rounded-full bg-[#2D1700]/85 px-3 py-1 text-xs font-bold text-[#FFF7E2]">
                  {t.momentsInside(featuredRecap.waiting_count || totalWaiting)}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/70 px-3 py-1 text-xs font-bold text-[#5A3200]">
                  <ClockIcon className="h-3.5 w-3.5" />
                  <span>
                    {t.opensLabel(
                      formatRecapShort(featuredRecap.recap_day, featuredRecap.recap_time)
                    )}
                  </span>
                </span>
              </div>

              {featuredCircle && featuredCircle.members.length > 0 ? (
                <div className="mt-3.5 flex items-center justify-center -space-x-2.5">
                  {featuredCircle.members.slice(0, 5).map((member) => (
                    <AvatarCircle
                      key={member.user_id}
                      name={member.name}
                      photoUrl={member.photo_url}
                      size="sm"
                      className="ring-2 ring-[#FFD36E]"
                    />
                  ))}
                </div>
              ) : null}
            </>
          ) : (
            <div className="mt-1 space-y-1">
              <p className="font-title text-xl font-extrabold text-[#2D1700]">
                {t.pitaaraTitle}
              </p>
              <p className="text-xs font-bold text-[#5A3200]">
                {t.noWaitingMoments}
              </p>
            </div>
          )}
        </div>
      </Link>

      {/* Recent Voice Drops & Chats */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="font-title text-[1.35rem] font-extrabold tracking-[-0.025em] text-ink">
            {t.chats}
          </h2>
          <Link
            href="/people"
            className="inline-flex items-center gap-0.5 rounded-full bg-primary-soft/80 px-3 py-1 text-xs font-bold text-plum transition hover:bg-primary-soft"
          >
            <span>All</span>
            <ChevronRightIcon className="h-3.5 w-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="space-y-2.5">
            {[0, 1, 2].map((skeleton) => (
              <div
                key={skeleton}
                className="pitaara-card flex animate-pulse items-center gap-3 rounded-[24px] p-3.5"
              >
                <div className="h-11 w-11 shrink-0 rounded-full bg-surface-muted" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-28 rounded-full bg-surface-muted" />
                  <div className="h-3 w-44 rounded-full bg-surface-muted/80" />
                </div>
                <div className="h-10 w-10 shrink-0 rounded-full bg-surface-muted" />
              </div>
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="pitaara-card flex flex-col items-center gap-2.5 rounded-[26px] px-5 py-7 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-plum">
              <MicIcon className="h-6 w-6" />
            </span>
            <p className="max-w-[260px] text-sm font-medium leading-relaxed text-muted">
              {t.noChatsYet}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {posts.slice(0, 5).map((post, idx) => {
              const displayName =
                post.sender?.id === myUserId
                  ? "You"
                  : post.sender?.name ?? "Member";
              return (
                <div
                  key={post.id}
                  style={{ animationDelay: `${idx * 45}ms` }}
                  className="pitaara-card-interactive animate-pitaara-fade-up flex items-center justify-between gap-3 rounded-[24px] px-3.5 py-3"
                >
                  <Link
                    href={`/chat/${post.circle_id}`}
                    className="flex min-w-0 flex-1 items-center gap-3"
                  >
                    <AvatarCircle
                      name={displayName}
                      photoUrl={post.sender?.photo_url}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate font-title text-[15.5px] font-bold leading-snug text-ink">
                          {displayName}
                        </p>
                        {post.circle && post.circle.type !== "direct" ? (
                          <span className="shrink-0 rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-bold text-muted">
                            {post.circle.name || post.circle.type}
                          </span>
                        ) : null}
                      </div>
                      <p className="truncate text-[13px] font-medium text-muted">
                        {post.original_text || "Voice moment"}
                      </p>
                    </div>
                  </Link>
                  {post.audio_url ? (
                    <AudioPlayer src={post.audio_url} variant="iconOnly" />
                  ) : (
                    <Link
                      href={`/chat/${post.circle_id}`}
                      aria-label="Open chat"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-plum transition hover:bg-plum hover:text-white active:scale-95"
                    >
                      <PlayIcon className="ml-0.5 h-4 w-4" />
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Horizontal Circles Strip */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="font-title text-[1.35rem] font-extrabold tracking-[-0.025em] text-ink">
            {t.groups}
          </h2>
          <Link
            href="/people?tab=groups"
            className="inline-flex items-center gap-0.5 rounded-full bg-surface-muted px-3 py-1 text-xs font-bold text-ink transition hover:bg-line"
          >
            <span>Manage</span>
            <ChevronRightIcon className="h-3.5 w-3.5" />
          </Link>
        </div>

        {groupCircles.length === 0 ? (
          <Link
            href="/people?tab=groups"
            className="pitaara-card-interactive flex items-center justify-between gap-3 rounded-[24px] px-4 py-4"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sage/60 text-green">
                <UsersIcon className="h-5 w-5" />
              </span>
              <p className="text-[13.5px] font-medium text-muted">
                {t.noGroupsYet}
              </p>
            </div>
            <ChevronRightIcon className="h-4 w-4 shrink-0 text-subtle" />
          </Link>
        ) : (
          <div className="no-scrollbar -mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-2">
            {groupCircles.map((group, idx) => {
              const tint = GROUP_CARD_TINTS[idx % GROUP_CARD_TINTS.length];
              return (
                <Link
                  key={group.id}
                  href={`/chat/${group.id}`}
                  className={`flex min-w-[148px] snap-start shrink-0 flex-col items-start justify-between gap-3.5 rounded-[26px] border p-4 shadow-[0_6px_18px_-10px_rgba(34,20,26,0.12)] transition-all hover:-translate-y-0.5 active:scale-[0.97] ${tint}`}
                >
                  <AvatarCircle
                    name={group.name || group.type}
                    size="md"
                    className="shadow-sm"
                  />
                  <div className="w-full space-y-1">
                    <p className="truncate font-title text-[16px] font-extrabold leading-tight tracking-[-0.02em] text-ink">
                      {group.name || group.type}
                    </p>
                    <p className="text-[11.5px] font-bold text-muted">
                      {group.members.length}{" "}
                      {group.members.length === 1 ? "person" : "people"}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
