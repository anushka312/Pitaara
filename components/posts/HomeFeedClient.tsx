"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { Message } from "@/components/Message";
import { AvatarCircle, OpenBoxArt } from "@/components/PitaaraArt";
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

  // Featured Pitaara box (first circle with waiting moments, or first group circle)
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

  return (
    <div className="space-y-6">
      {/* Header matching 02 · Lid Lifts · 0.3–0.55s-2.png */}
      <div>
        <h1 className="font-title text-4xl font-extrabold leading-tight tracking-tight text-green">
          {t.homeTitle}
        </h1>
        <p className="font-heading text-xl text-ink">
          {t.namaste}, {userName}!
        </p>
      </div>

      {error ? <Message tone="error">{error}</Message> : null}

      {/* Big Marigold "This week's Pitaara" card */}
      <Link
        href={featuredRecap ? `/recap?circle_id=${featuredRecap.id}` : "/recap"}
        className="block rounded-[32px] bg-marigold px-5 pt-6 pb-5 text-center shadow-sm transition active:scale-[0.99]"
      >
        <h2 className="font-heading text-3xl leading-tight text-plum">
          {t.thisWeeksPitaara}
        </h2>
        <OpenBoxArt stage="full" className="mx-auto my-2 h-44 w-48" />

        {featuredRecap ? (
          <>
            <p className="text-sm font-bold text-ink">
              {t.momentsInside(featuredRecap.waiting_count || totalWaiting)} ·{" "}
              {t.opensLabel(
                formatRecapShort(featuredRecap.recap_day, featuredRecap.recap_time)
              )}
            </p>
            {featuredCircle && featuredCircle.members.length > 0 ? (
              <div className="mt-3 flex items-center justify-center -space-x-2">
                {featuredCircle.members.slice(0, 5).map((member) => (
                  <AvatarCircle
                    key={member.user_id}
                    name={member.name}
                    photoUrl={member.photo_url}
                    size="sm"
                    className="border-2 border-ink/80"
                  />
                ))}
              </div>
            ) : null}
            <p className="mt-2 font-heading text-lg text-ink">
              {featuredRecap.name || featuredRecap.type}
            </p>
          </>
        ) : (
          <p className="text-sm font-bold text-ink">{t.noWaitingMoments}</p>
        )}
      </Link>

      {/* Chats section */}
      <section className="space-y-3">
        <Link
          href="/people"
          className="inline-flex items-center gap-1 font-heading text-2xl text-plum"
        >
          <span>{t.chats}</span>
          <span aria-hidden="true">›</span>
        </Link>

        {loading ? (
          <div className="pitaara-card rounded-3xl p-5 text-center text-sm font-semibold text-muted">
            {t.loading}
          </div>
        ) : posts.length === 0 ? (
          <div className="pitaara-card rounded-3xl p-5 text-center text-sm font-medium text-muted">
            {t.noChatsYet}
          </div>
        ) : (
          <div className="space-y-2.5">
            {posts.slice(0, 5).map((post) => {
              const displayName =
                post.sender?.id === myUserId
                  ? "You"
                  : post.sender?.name ?? "Member";
              return (
                <div
                  key={post.id}
                  className="pitaara-card flex items-center justify-between gap-3 rounded-3xl px-4 py-3"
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
                      <p className="font-heading text-xl leading-tight text-green">
                        {displayName}
                      </p>
                      <p className="truncate text-sm text-ink">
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
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-hot-pink text-white"
                    >
                      <svg viewBox="0 0 24 24" className="ml-0.5 h-5 w-5" fill="currentColor">
                        <path d="M8 5.5v13l10-6.5-10-6.5Z" />
                      </svg>
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Groups horizontal strip matching 02 · Lid Lifts · 0.3–0.55s-3.png */}
      <section className="space-y-3">
        <Link
          href="/people?tab=groups"
          className="inline-flex items-center gap-1 font-heading text-2xl text-plum"
        >
          <span>{t.groups}</span>
          <span aria-hidden="true">›</span>
        </Link>

        {groupCircles.length === 0 ? (
          <div className="pitaara-card rounded-3xl p-4 text-center text-sm text-muted">
            {t.noGroupsYet}
          </div>
        ) : (
          <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2">
            {groupCircles.map((group) => (
              <Link
                key={group.id}
                href={`/chat/${group.id}`}
                className="pitaara-card flex min-w-[136px] shrink-0 flex-col items-center justify-between gap-2 rounded-3xl p-4 text-center transition active:scale-[0.98]"
              >
                <AvatarCircle name={group.name || group.type} size="lg" />
                <div>
                  <p className="font-heading text-lg leading-tight text-green">
                    {group.name || group.type}
                  </p>
                  <p className="text-xs font-medium text-muted">
                    {group.members.length} {group.members.length === 1 ? "person" : "people"}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
