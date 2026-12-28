"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { PhoneIcon, PlayIcon } from "@/components/Icons";
import { Message } from "@/components/Message";
import { Parchi, type ParchiKind } from "@/components/Parchi";
import { AvatarCircle, GroupAvatar } from "@/components/PitaaraArt";
import { RecordModal } from "@/components/record/RecordModal";
import { SectionHeader } from "@/components/SectionHeader";
import { useI18n } from "@/components/I18nProvider";
import { useProfileSheet } from "@/components/profile/ProfileProvider";
import {
  deriveShortTeaserTitle,
  formatRecapShort,
  languageLabel,
  sanitizeTelHref,
} from "@/lib/format";

interface CircleMember {
  user_id: string;
  username?: string;
  name: string;
  language?: string;
  phone?: string | null;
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
  delivery?: "now" | "recap";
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

/**
 * Exact Main / Home screen from pitaara-ui_(1).html:
 * - Header: Good evening + name + 44px avatar
 * - Dotted orange gradient hero card with 3 tilted Kalam parchis + marigold "Drop your parchi" button
 * - "Sent to you now" + "See all" white card with #FFEBD9 play circles
 * - "Haven’t talked lately" white card with green Call circles
 */
export function HomeFeedClient({
  userName,
  myUserId,
  userPhotoUrl,
}: {
  userName: string;
  myUserId: string;
  userPhotoUrl?: string | null;
}) {
  const { t, lang } = useI18n();
  const { openProfile } = useProfileSheet();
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

  const totalWaiting = recapCircles.reduce((sum, c) => sum + c.waiting_count, 0);
  const firstName = userName?.trim().split(/\s+/)[0] || userName;

  // Honest parchi teasers: NEVER leak Pitaara message content on the Home screen.
  const teaserParchis = useMemo(() => {
    if (totalWaiting > 0) {
      const members = featuredCircle?.members ?? [];
      const count = Math.min(3, totalWaiting);
      return Array.from({ length: count }).map((_, idx) => {
        const memberName = members[idx]?.name?.split(/\s+/)[0] || "Family";
        return {
          key: `sealed-${idx}`,
          senderName: memberName,
          title: t.sealedLabel,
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
        title: deriveShortTeaserTitle(null, firstPost?.kind ?? "text", hasPhoto),
        kind,
      };
    });
  }, [featuredCircle, recapGroups, t.sealedLabel, totalWaiting]);

  // One row per person/circle in "Sent to you now" (direct chat / immediate messages only, never Pitaara recap notes)
  const latestChats = useMemo(() => {
    const seenCircles = new Set<string>();
    const items: Array<{
      post: PostItem;
      isDirect: boolean;
      displayName: string;
      photoUrl: string | null;
      profileUsername: string | null;
      groupMembers: Array<{ name: string; photo_url?: string | null }>;
    }> = [];

    for (const post of posts) {
      if (post.delivery === "recap") continue;
      if (seenCircles.has(post.circle_id)) continue;
      seenCircles.add(post.circle_id);

      const circle = circles.find((c) => c.id === post.circle_id);
      const isDirect = circle?.type === "direct" || post.circle?.type === "direct";
      const otherMember = isDirect
        ? circle?.members.find((m) => m.user_id !== myUserId) ?? circle?.members[0] ?? null
        : null;

      const displayName = isDirect
        ? otherMember?.name || (post.sender?.id !== myUserId ? post.sender?.name : null) || "Friend"
        : post.circle?.name || circle?.name || (post.sender?.id === myUserId ? "You" : post.sender?.name ?? "Group");

      const photoUrl = isDirect
        ? otherMember?.photo_url ?? (post.sender?.id !== myUserId ? post.sender?.photo_url ?? null : null)
        : null;

      const profileUsername = isDirect
        ? otherMember?.username ?? (post.sender?.id !== myUserId ? post.sender?.username ?? null : null)
        : null;

      const groupMembers = isDirect
        ? []
        : (circle?.members ?? []).map((m) => ({
            name: m.name,
            photo_url: m.photo_url ?? null,
          }));

      items.push({ post, isDirect, displayName, photoUrl, profileUsername, groupMembers });
      if (items.length >= 3) break;
    }

    return items;
  }, [circles, myUserId, posts]);

  // Direct friends to nudge in "Haven't talked lately"
  const catchUpFriends = useMemo(() => {
    return circles
      .filter((c) => c.type === "direct")
      .map((c) => {
        const other = c.members.find((m) => m.user_id !== myUserId) ?? c.members[0];
        return {
          circleId: c.id,
          username: other?.username ?? "",
          name: other?.name ?? "Friend",
          photoUrl: other?.photo_url ?? null,
          phone: other?.phone ?? null,
          langLabel: languageLabel(other?.language, lang),
        };
      })
      .slice(0, 3);
  }, [circles, lang, myUserId]);

  const greetingText = useMemo(() => {
    const hr = new Date().getHours();
    if (hr < 12) return t.goodMorning;
    if (hr < 17) return t.goodAfternoon;
    return t.goodEvening;
  }, [t.goodAfternoon, t.goodEvening, t.goodMorning]);

  return (
    <div className="flex flex-col gap-[14px]">
      <header className="flex h-[76px] flex-none items-center justify-between">
        <div className="min-w-0">
          <div className="text-[13px] text-[#554D52]">{greetingText}</div>
          <h1 className="m-0 truncate text-[24px] font-extrabold text-[#1F1A1D]">
            {firstName}
          </h1>
        </div>
        <Link href="/settings" aria-label={t.navSettings} className="shrink-0">
          <AvatarCircle name={userName} photoUrl={userPhotoUrl} size="md" />
        </Link>
      </header>

      {error ? <Message tone="error">{error}</Message> : null}

      {/* Hero card matching #Main section exactly */}
      <section className="pitaara-hero-card flex flex-none flex-col gap-[10px] p-4">
        <Link
          href={featuredRecap ? `/recap?circle_id=${featuredRecap.id}` : "/recap"}
          className="block"
        >
          <div className="text-[12px] text-[#FFE6CF]">
            {featuredRecap
              ? `${featuredRecap.name || featuredRecap.type} · ${t.opensLabel(
                  formatRecapShort(featuredRecap.recap_day, featuredRecap.recap_time)
                )}`
              : t.thisWeeksPitaara}
          </div>
          <div className="d text-[28px] font-extrabold leading-tight text-white">
            {totalWaiting > 0
              ? t.momentsWaiting(totalWaiting)
              : recapGroups.length > 0
              ? t.parchisReady(recapGroups.length)
              : t.noWaitingMoments}
          </div>

          {teaserParchis.length > 0 ? (
            <div className="flex flex-none justify-center gap-[4px] py-[10px]">
              {teaserParchis.map((p, idx) => (
                <Parchi
                  key={p.key}
                  senderName={p.senderName}
                  title={p.title}
                  kind={p.kind}
                  index={idx}
                />
              ))}
            </div>
          ) : (
            <div className="my-2 rounded-[14px] bg-black/15 px-3 py-4 text-center text-[13px] font-medium text-[#FFE6CF]">
              {t.noWaitingMoments}
            </div>
          )}
        </Link>

        <button
          type="button"
          onClick={() => setRecordOpen(true)}
          className="h-[46px] w-full cursor-pointer rounded-[14px] border-0 bg-[#FFC22E] text-[15px] font-bold text-[#2A0B1E]"
        >
          {t.dropYourParchi}
        </button>
      </section>

      {/* Sent to you now */}
      <SectionHeader
        title={t.sentToYouNow}
        action={
          <Link href="/people" className="text-[#B8430A]">
            {t.seeAll}
          </Link>
        }
      />

      {loading ? (
        <div className="pitaara-card overflow-hidden">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className={`flex min-h-[68px] animate-pulse items-center gap-3 px-[14px] ${
                i > 0 ? "border-t border-[#F1E6D6]" : ""
              }`}
            >
              <div className="h-[44px] w-[44px] rounded-full bg-[#F3EEE9]" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-24 rounded bg-[#F3EEE9]" />
                <div className="h-3 w-40 rounded bg-[#F3EEE9]" />
              </div>
            </div>
          ))}
        </div>
      ) : latestChats.length === 0 ? (
        <div className="pitaara-card px-4 py-6 text-center text-[14px] text-[#554D52]">
          {t.noChatsYet}
        </div>
      ) : (
        <div className="pitaara-card overflow-hidden">
          {latestChats.map(
            ({ post, isDirect, displayName, photoUrl, profileUsername, groupMembers }, idx) => {
              const snippet = post.original_text || "Voice moment";
              const previewText =
                post.sender?.id === myUserId ? `You: ${snippet}` : snippet;
              return (
                <div
                  key={post.circle_id}
                  className={`flex min-h-[68px] items-center gap-3 px-[14px] ${
                    idx > 0 ? "border-t border-[#F1E6D6]" : ""
                  }`}
                >
                  {isDirect ? (
                    <button
                      type="button"
                      onClick={() => profileUsername && openProfile(profileUsername)}
                      aria-label={`Open ${displayName}’s profile`}
                      className="flex-none cursor-pointer border-0 bg-transparent p-0"
                    >
                      <AvatarCircle
                        name={displayName}
                        photoUrl={photoUrl}
                        size="md"
                      />
                    </button>
                  ) : (
                    <Link
                      href={`/chat/${post.circle_id}`}
                      aria-label={`Open ${displayName}`}
                      className="flex-none"
                    >
                      <GroupAvatar
                        name={displayName}
                        members={groupMembers}
                        size="md"
                      />
                    </Link>
                  )}
                  <div className="min-w-0 flex-1 leading-[1.45]">
                    {isDirect ? (
                      <button
                        type="button"
                        onClick={() => profileUsername && openProfile(profileUsername)}
                        className="block max-w-full cursor-pointer truncate border-0 bg-transparent p-0 text-left font-semibold text-[#1F1A1D]"
                      >
                        {displayName}
                      </button>
                    ) : (
                      <Link
                        href={`/chat/${post.circle_id}`}
                        className="block max-w-full truncate font-semibold text-[#1F1A1D]"
                      >
                        {displayName}
                      </Link>
                    )}
                    <Link
                      href={`/chat/${post.circle_id}`}
                      className="block truncate text-[13px] text-[#554D52]"
                    >
                      {previewText}
                    </Link>
                  </div>
                {post.audio_url ? (
                  <AudioPlayer
                    src={post.audio_url}
                    variant="iconOnly"
                    tone="soft"
                    label={displayName}
                  />
                ) : (
                  <Link
                    href={`/chat/${post.circle_id}`}
                    aria-label={`Open ${displayName}`}
                    className="flex h-[44px] w-[44px] flex-none items-center justify-center rounded-full border border-[#FFEBD9] bg-[#FFEBD9] text-[#B8430A]"
                  >
                    <PlayIcon className="ml-0.5 h-[16px] w-[16px]" />
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Haven't talked lately */}
      <SectionHeader title={t.haventTalkedLately} />

      <div className="pitaara-card overflow-hidden">
        {catchUpFriends.length === 0 ? (
          <Link
            href="/add-friend"
            className="flex min-h-[68px] items-center gap-3 px-[14px]"
          >
            <div className="flex-1 leading-[1.45]">
              <div className="font-semibold text-[#1F1A1D]">{t.addFriend}</div>
              <div className="text-[13px] text-[#554D52]">
                {t.twoPeopleCanChat}
              </div>
            </div>
            <span aria-hidden="true" className="text-[20px] text-[#9A9195]">
              ›
            </span>
          </Link>
        ) : (
          catchUpFriends.map((friend, idx) => {
            const telHref = sanitizeTelHref(friend.phone);
            return (
              <div
                key={friend.circleId}
                className={`flex min-h-[68px] items-center gap-3 px-[14px] ${
                  idx > 0 ? "border-t border-[#F1E6D6]" : ""
                }`}
              >
                <button
                  type="button"
                  onClick={() => friend.username && openProfile(friend.username)}
                  aria-label={`Open ${friend.name}’s profile`}
                  className="flex-none cursor-pointer border-0 bg-transparent p-0"
                >
                  <AvatarCircle
                    name={friend.name}
                    photoUrl={friend.photoUrl}
                    size="md"
                  />
                </button>
                <div className="min-w-0 flex-1 leading-[1.45]">
                  <button
                    type="button"
                    onClick={() => friend.username && openProfile(friend.username)}
                    className="block max-w-full cursor-pointer truncate border-0 bg-transparent p-0 text-left font-semibold text-[#1F1A1D]"
                  >
                    {friend.name}
                  </button>
                  <Link
                    href={`/chat/${friend.circleId}`}
                    className="block truncate text-[13px] text-[#554D52]"
                  >
                    {friend.langLabel}
                  </Link>
                </div>
                {telHref ? (
                  <a
                    href={telHref}
                    aria-label={`Call ${friend.name}`}
                    className="flex h-[44px] w-[44px] flex-none items-center justify-center rounded-full border border-[#E6F2D5] bg-[#E6F2D5] text-[#2F6B1F]"
                  >
                    <PhoneIcon className="h-[18px] w-[18px]" />
                  </a>
                ) : (
                  <Link
                    href={`/chat/${friend.circleId}`}
                    aria-label={`Message ${friend.name}`}
                    className="flex h-[44px] w-[44px] flex-none items-center justify-center rounded-full border border-[#E6F2D5] bg-[#E6F2D5] text-[#2F6B1F]"
                  >
                    <PhoneIcon className="h-[18px] w-[18px]" />
                  </Link>
                )}
              </div>
            );
          })
        )}
      </div>

      <RecordModal
        open={recordOpen}
        onClose={() => setRecordOpen(false)}
        defaultDeliveryMode="recap"
      />
    </div>
  );
}
