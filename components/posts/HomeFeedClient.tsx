"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { ChevronRightIcon, MicIcon, PlayIcon } from "@/components/Icons";
import { Message } from "@/components/Message";
import { Parchi, type ParchiKind } from "@/components/Parchi";
import { AvatarCircle } from "@/components/PitaaraArt";
import { RecordModal } from "@/components/record/RecordModal";
import { useI18n } from "@/components/I18nProvider";
import { deriveShortTeaserTitle, formatRecapShort } from "@/lib/format";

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
  kind?: "voice" | "text";
  original_text: string | null;
  audio_url: string | null;
  photo_url?: string | null;
  created_at?: string;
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

interface RecapGroup {
  sender: { id: string; name: string };
  posts: Array<{
    id: string;
    kind: "voice" | "text";
    original_text: string | null;
    photo_url: string | null;
  }>;
}

const DAY_LABELS = ["M", "T", "W", "T", "F", "S", "S"];

export function HomeFeedClient({
  userName,
  myUserId,
}: {
  userName: string;
  myUserId: string;
}) {
  const { t, lang } = useI18n();
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [circles, setCircles] = useState<CircleItem[]>([]);
  const [recapCircles, setRecapCircles] = useState<RecapCircleSummary[]>([]);
  const [recapGroups, setRecapGroups] = useState<RecapGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [recordOpen, setRecordOpen] = useState(false);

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
          recapRes.json() as Promise<{
            circles?: RecapCircleSummary[];
            groups?: RecapGroup[];
            error?: string;
          }>,
        ]);

        if (!postsRes.ok) {
          setError(postsData.error ?? t.errorGeneric);
          return;
        }
        setPosts(postsData.posts ?? []);
        setCircles((circlesData.circles ?? []).filter((c) => c.my_status === "joined"));
        setRecapCircles(recapData.circles ?? []);
        setRecapGroups(recapData.groups ?? []);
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

  // Build up to 3 honest teaser parchis:
  // - If sealed waiting moments exist, NEVER leak content — show member/sealed teaser only.
  // - Otherwise, if an opened box exists, show released sender + kind + short title.
  const teaserParchis = useMemo(() => {
    if (totalWaiting > 0) {
      const members = featuredCircle?.members ?? [];
      const count = Math.min(3, totalWaiting);
      return Array.from({ length: count }).map((_, idx) => {
        const memberName = members[idx]?.name?.split(/\s+/)[0] || "Family";
        return {
          key: `sealed-${idx}`,
          senderName: memberName,
          title: lang === "hi" ? "रविवार तक बंद" : "Sealed slip",
          kind: "sealed" as ParchiKind,
        };
      });
    }

    return recapGroups.slice(0, 3).map((group) => {
      const firstPost = group.posts[0];
      const hasPhoto = Boolean(firstPost?.photo_url);
      const kind: ParchiKind =
        firstPost?.kind === "voice" ? "voice" : hasPhoto ? "photo" : "note";
      return {
        key: group.sender.id,
        senderName: group.sender.name.split(/\s+/)[0] || group.sender.name,
        title: deriveShortTeaserTitle(
          firstPost?.original_text,
          firstPost?.kind ?? "text",
          hasPhoto
        ),
        kind,
      };
    });
  }, [featuredCircle, lang, recapGroups, totalWaiting]);

  // Compute real Mon–Sun activity counts for the past 7 days
  const weekBars = useMemo(() => {
    const counts = [0, 0, 0, 0, 0, 0, 0];
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const cutoff = startOfToday.getTime() - 6 * 86400000;

    for (const post of posts) {
      if (!post.created_at) continue;
      const d = new Date(post.created_at);
      if (d.getTime() < cutoff) continue;
      const mondayIndex = (d.getDay() + 6) % 7;
      counts[mondayIndex] += 1;
    }

    const max = Math.max(1, ...counts);
    const todayIdx = (now.getDay() + 6) % 7;
    return counts.map((count, idx) => ({
      label: DAY_LABELS[idx],
      count,
      heightPct: count === 0 ? 12 : Math.max(24, Math.round((count / max) * 100)),
      isToday: idx === todayIdx,
    }));
  }, [posts]);

  const greetingText = useMemo(() => {
    if (lang === "hi") return t.namaste;
    const hr = new Date().getHours();
    if (hr < 12) return "Good morning";
    if (hr < 17) return "Good afternoon";
    return "Good evening";
  }, [lang, t.namaste]);

  return (
    <div className="space-y-6 animate-pitaara-slide-in">
      {/* Header */}
      <header className="flex items-center justify-between gap-3 pt-1">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-muted">{greetingText}</p>
          <h1 className="truncate font-title text-[26px] font-bold leading-tight tracking-[-0.025em] text-ink">
            {firstName}
          </h1>
        </div>
        <Link
          href="/settings"
          aria-label={t.navSettings}
          className="shrink-0 rounded-full transition-transform active:scale-95"
        >
          <AvatarCircle name={userName} size="md" />
        </Link>
      </header>

      {error ? <Message tone="error">{error}</Message> : null}

      {/* Hero Weekly Box Card — flat plum, tilted parchi teasers, one main action */}
      <section className="space-y-4 rounded-[20px] bg-plum p-5 text-white">
        <Link
          href={featuredRecap ? `/recap?circle_id=${featuredRecap.id}` : "/recap"}
          className="block"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[12.5px] font-medium text-cream">
                {featuredRecap
                  ? `${featuredRecap.name || featuredRecap.type} · ${t
                      .opensLabel(
                        formatRecapShort(
                          featuredRecap.recap_day,
                          featuredRecap.recap_time
                        )
                      )
                      .toLowerCase()}`
                  : t.thisWeeksPitaara}
              </p>
              <h2 className="mt-1 font-title text-[28px] font-bold leading-[1.12] tracking-[-0.025em] text-white">
                {totalWaiting > 0
                  ? `${totalWaiting} ${totalWaiting === 1 ? "moment" : "moments"} waiting`
                  : recapGroups.length > 0
                  ? `${recapGroups.length} ${recapGroups.length === 1 ? "person" : "people"} shared`
                  : t.noWaitingMoments}
              </h2>
            </div>
            <ChevronRightIcon className="mt-1 h-5 w-5 shrink-0 text-white/80" />
          </div>

          {teaserParchis.length > 0 ? (
            <div className="mt-5 flex items-stretch justify-center gap-2 py-1">
              {teaserParchis.map((p, idx) => (
                <Parchi
                  key={p.key}
                  senderName={p.senderName}
                  title={p.title}
                  kind={p.kind}
                  index={idx}
                  size="sm"
                />
              ))}
            </div>
          ) : (
            <div className="mt-5 flex items-center justify-center rounded-[16px] bg-dark px-4 py-5 text-center">
              <p className="text-xs font-medium text-dark-muted">
                {t.noWaitingMoments}
              </p>
            </div>
          )}
        </Link>

        <button
          type="button"
          onClick={() => setRecordOpen(true)}
          className="inline-flex h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-[17px] bg-marigold text-[15px] font-bold text-ink transition-opacity hover:opacity-92 active:scale-[0.98]"
        >
          <MicIcon className="h-[18px] w-[18px] stroke-[2]" />
          <span>{lang === "hi" ? "अपनी पर्ची डालें" : "Drop your parchi"}</span>
        </button>
      </section>

      {/* This week bars — subtle growing motion driven by real posts */}
      <section className="pitaara-card space-y-3 p-4">
        <div className="flex items-center justify-between">
          <h2 className="font-title text-[16px] font-bold tracking-[-0.015em] text-ink">
            {lang === "hi" ? "इस हफ़्ते की यादें" : "This week"}
          </h2>
          <span className="text-xs font-medium text-muted">
            {posts.length} {posts.length === 1 ? "moment" : "moments"}
          </span>
        </div>
        <div className="grid h-[76px] grid-cols-7 items-end gap-2 pt-2">
          {weekBars.map((bar, idx) => (
            <div key={idx} className="flex h-full flex-col items-center justify-end gap-1.5">
              <div className="flex h-[52px] w-full items-end justify-center">
                <span
                  aria-label={`${bar.label}: ${bar.count}`}
                  className={`animate-pitaara-bar-grow block w-full max-w-[26px] rounded-[7px] ${
                    bar.count > 0
                      ? bar.isToday
                        ? "bg-plum"
                        : "bg-peach"
                      : "bg-surface-muted"
                  }`}
                  style={{
                    height: `${bar.heightPct}%`,
                    animationDelay: `${idx * 45}ms`,
                  }}
                />
              </div>
              <span
                className={`text-[11px] leading-none ${
                  bar.isToday ? "font-bold text-plum" : "font-medium text-muted"
                }`}
              >
                {bar.label}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Recent Chats */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="font-title text-[18px] font-bold tracking-[-0.02em] text-ink">
            {t.chats}
          </h2>
          <Link
            href="/people"
            className="text-xs font-semibold text-plum hover:underline underline-offset-4"
          >
            {lang === "hi" ? "सभी" : "See all"}
          </Link>
        </div>

        {loading ? (
          <div className="pitaara-card divide-y divide-line overflow-hidden">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex animate-pulse items-center gap-3 px-4 py-3.5">
                <div className="h-11 w-11 shrink-0 rounded-full bg-surface-muted" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-24 rounded bg-surface-muted" />
                  <div className="h-3 w-40 rounded bg-surface-muted" />
                </div>
              </div>
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="pitaara-card px-5 py-7 text-center">
            <p className="text-sm font-medium text-muted">{t.noChatsYet}</p>
          </div>
        ) : (
          <div className="pitaara-card divide-y divide-line overflow-hidden">
            {posts.slice(0, 5).map((post) => {
              const displayName =
                post.sender?.id === myUserId
                  ? "You"
                  : post.sender?.name ?? "Member";
              return (
                <div
                  key={post.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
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
                      <p className="truncate font-title text-[15px] font-bold leading-snug text-ink">
                        {displayName}
                      </p>
                      <p className="truncate text-[13px] text-muted">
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
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-bg text-ink transition-colors hover:border-line-strong"
                    >
                      <PlayIcon className="ml-0.5 h-3.5 w-3.5" />
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Groups */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="font-title text-[18px] font-bold tracking-[-0.02em] text-ink">
            {t.groups}
          </h2>
          <Link
            href="/people?tab=groups"
            className="text-xs font-semibold text-plum hover:underline underline-offset-4"
          >
            {lang === "hi" ? "प्रबंधन" : "Manage"}
          </Link>
        </div>

        {groupCircles.length === 0 ? (
          <Link
            href="/people?tab=groups"
            className="pitaara-card-interactive flex items-center justify-between gap-3 px-4 py-4"
          >
            <p className="text-sm font-medium text-muted">{t.noGroupsYet}</p>
            <ChevronRightIcon className="h-4 w-4 shrink-0 text-subtle" />
          </Link>
        ) : (
          <div className="no-scrollbar -mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-1">
            {groupCircles.map((group) => (
              <Link
                key={group.id}
                href={`/chat/${group.id}`}
                className="pitaara-card-interactive flex min-w-[144px] snap-start shrink-0 flex-col items-start gap-3 p-4"
              >
                <AvatarCircle name={group.name || group.type} size="sm" />
                <div className="w-full space-y-0.5">
                  <p className="truncate font-title text-[15px] font-bold leading-tight text-ink">
                    {group.name || group.type}
                  </p>
                  <p className="text-xs text-muted">
                    {group.members.length}{" "}
                    {group.members.length === 1 ? "person" : "people"}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <RecordModal
        open={recordOpen}
        onClose={() => setRecordOpen(false)}
        defaultDeliveryMode="recap"
      />
    </div>
  );
}
