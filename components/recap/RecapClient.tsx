"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { BigButton } from "@/components/BigButton";
import { ChevronLeftIcon, ChevronRightIcon, PhoneIcon } from "@/components/Icons";
import { Loading } from "@/components/Loading";
import { Message } from "@/components/Message";
import { MomentPlayer } from "@/components/MomentPlayer";
import { Parchi, type ParchiKind } from "@/components/Parchi";
import { AvatarCircle, PitaaraLogoMark } from "@/components/PitaaraArt";
import { useI18n } from "@/components/I18nProvider";
import { useProfileSheet } from "@/components/profile/ProfileProvider";
import { RecordModal } from "@/components/record/RecordModal";
import {
  deriveShortTeaserTitle,
  formatRecapShort,
  sanitizeTelHref,
} from "@/lib/format";

interface RecapSender {
  id: string;
  name: string;
  username: string;
  phone: string | null;
  photo_url: string | null;
}

interface RecapPost {
  id: string;
  circle_id: string;
  kind: "voice" | "text";
  original_text: string | null;
  original_language: string | null;
  audio_url: string | null;
  photo_url: string | null;
  created_at: string;
  saved_by_me?: boolean;
  circle: { id: string; name: string | null; type: string } | null;
  translation?: TranslationData | null;
}

interface RecapGroup {
  sender: RecapSender;
  posts: RecapPost[];
}

interface CircleSummary {
  id: string;
  name: string | null;
  type: string;
  recap_day: string;
  recap_time: string;
  timezone: string;
  is_creator: boolean;
  waiting_count: number;
  next_release_at: string | null;
  last_opened_at: string | null;
}

interface TranslationData {
  text: string;
  audio_url: string | null;
  cached?: boolean;
  language?: string;
  speech_pace?: number;
  translation_unavailable?: boolean;
}

type ViewStage = "box" | "opening" | "inside" | "moment" | "end";

function collectTranslationsFromGroups(
  groupList: RecapGroup[]
): Record<string, TranslationData> {
  const map: Record<string, TranslationData> = {};
  for (const group of groupList) {
    for (const post of group.posts) {
      if (post.translation && post.translation.text) {
        map[post.id] = post.translation;
        const paceKey =
          post.translation.speech_pace && post.translation.speech_pace !== 1
            ? `${post.id}:pace:${post.translation.speech_pace}`
            : `${post.id}:pace:normal`;
        map[paceKey] = post.translation;
      }
    }
  }
  return map;
}

/**
 * Exact Box, Opening, Inside, Moment, and End screens from pitaara-ui_(1).html.
 */
export function RecapClient({
  initialCircleId,
}: {
  initialCircleId?: string | null;
}) {
  const { t, lang } = useI18n();
  const { openProfile } = useProfileSheet();
  const [selectedCircleId, setSelectedCircleId] = useState(initialCircleId ?? "");
  const [circles, setCircles] = useState<CircleSummary[]>([]);
  const [groups, setGroups] = useState<RecapGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [openingDemo, setOpeningDemo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [stage, setStage] = useState<ViewStage>("box");
  const [groupIndex, setGroupIndex] = useState(0);
  const [postIndex, setPostIndex] = useState(0);

  const [translations, setTranslations] = useState<Record<string, TranslationData>>({});
  const [showOriginalByPost, setShowOriginalByPost] = useState<Record<string, boolean>>({});
  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const autoAttemptedRef = useRef<Set<string>>(new Set());
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedOverrides, setSavedOverrides] = useState<Record<string, boolean>>({});

  const [recordOpen, setRecordOpen] = useState(false);
  const [replyTarget, setReplyTarget] = useState<{
    postId: string;
    circleId: string;
    text?: string | null;
  } | null>(null);

  const loadRecap = useCallback(
    async (circleIdValue: string) => {
      setLoading(true);
      setError(null);
      try {
        const qs = circleIdValue ? `?circle_id=${encodeURIComponent(circleIdValue)}` : "";
        const res = await fetch(`/api/recap${qs}`);
        const data = (await res.json()) as {
          groups?: RecapGroup[];
          circles?: CircleSummary[];
          error?: string;
        };
        if (!res.ok) {
          setError(data.error ?? t.errorGeneric);
          return;
        }
        const nextGroups = data.groups ?? [];
        setCircles(data.circles ?? []);
        setGroups(nextGroups);
        setTranslations((prev) => ({
          ...collectTranslationsFromGroups(nextGroups),
          ...prev,
        }));
      } catch {
        setError(t.errorGeneric);
      } finally {
        setLoading(false);
      }
    },
    [t.errorGeneric]
  );

  useEffect(() => {
    let cancelled = false;
    const qs = selectedCircleId ? `?circle_id=${encodeURIComponent(selectedCircleId)}` : "";
    fetch(`/api/recap${qs}`)
      .then(async (res) => {
        const data = (await res.json()) as {
          groups?: RecapGroup[];
          circles?: CircleSummary[];
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok) {
          setError(data.error ?? t.errorGeneric);
          return;
        }
        const nextGroups = data.groups ?? [];
        setCircles(data.circles ?? []);
        setGroups(nextGroups);
        setTranslations((prev) => ({
          ...collectTranslationsFromGroups(nextGroups),
          ...prev,
        }));
      })
      .catch(() => {
        if (!cancelled) setError(t.errorGeneric);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCircleId, t.errorGeneric]);

  const activeCircle =
    circles.find((c) => c.id === selectedCircleId) ?? circles[0] ?? null;

  const totalWaiting = selectedCircleId
    ? activeCircle?.waiting_count ?? 0
    : circles.reduce((sum, c) => sum + c.waiting_count, 0);

  const totalOpenedMoments = groups.reduce((sum, g) => sum + g.posts.length, 0);

  // Honest teaser parchis: never leak unreleased text before release_at
  const boxParchis = useMemo(() => {
    if (totalWaiting > 0) {
      const count = Math.min(3, totalWaiting);
      return Array.from({ length: count }).map((_, idx) => ({
        key: `sealed-${idx}`,
        senderName: activeCircle?.name?.split(/\s+/)[0] || t.pitaaraTitle,
        title: t.sealedLabel,
        kind: "sealed" as ParchiKind,
      }));
    }
    return groups.slice(0, 3).map((group) => {
      const first = group.posts[0];
      const hasPhoto = Boolean(first?.photo_url);
      const kind: ParchiKind = first?.kind === "voice" ? "voice" : hasPhoto ? "photo" : "note";
      return {
        key: group.sender.id,
        senderName: group.sender.name.split(/\s+/)[0] || group.sender.name,
        title: deriveShortTeaserTitle(first?.original_text, first?.kind ?? "text", hasPhoto),
        kind,
      };
    });
  }, [activeCircle?.name, groups, t.pitaaraTitle, t.sealedLabel, totalWaiting]);

  async function handleOpenNowDemo() {
    const targets = selectedCircleId
      ? activeCircle && activeCircle.is_creator && activeCircle.waiting_count > 0
        ? [activeCircle]
        : []
      : circles.filter((c) => c.is_creator && c.waiting_count > 0);
    if (targets.length === 0) return;

    setOpeningDemo(true);
    setError(null);
    try {
      for (const target of targets) {
        const res = await fetch("/api/recap", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ circle_id: target.id }),
        });
        const data = (await res.json()) as { opened_count?: number; error?: string };
        if (!res.ok) {
          setError(data.error ?? t.errorGeneric);
          return;
        }
      }
      await loadRecap(selectedCircleId);
      setStage("opening");
    } catch {
      setError(t.errorGeneric);
    } finally {
      setOpeningDemo(false);
    }
  }

  const handleEnsureTranslated = useCallback(
    async (post: RecapPost, speechPace?: number) => {
      const cacheKey = speechPace
        ? `${post.id}:pace:${speechPace}`
        : `${post.id}:pace:normal`;
      if (translations[cacheKey]) {
        setTranslations((prev) => ({ ...prev, [post.id]: prev[cacheKey] }));
        setShowOriginalByPost((prev) => ({ ...prev, [post.id]: false }));
        return;
      }
      setTranslatingId(post.id);
      setError(null);
      try {
        const qs = speechPace ? `?speech_pace=${encodeURIComponent(String(speechPace))}` : "";
        const res = await fetch(`/api/posts/${post.id}/translation${qs}`);
        const data = (await res.json()) as {
          translation?: TranslationData;
          cached?: boolean;
          translation_unavailable?: boolean;
          warning?: string | null;
          error?: string;
        };
        if (!res.ok || !data.translation) {
          setError(data.error ?? t.errorGeneric);
          return;
        }
        if (data.translation_unavailable || data.warning) {
          setError(data.warning || "translation unavailable");
        }
        const entry = {
          ...data.translation,
          cached: Boolean(data.cached),
          translation_unavailable: Boolean(
            data.translation_unavailable ?? data.translation.translation_unavailable
          ),
        };
        setTranslations((prev) => ({
          ...prev,
          [cacheKey]: entry,
          [post.id]: entry,
        }));
        setShowOriginalByPost((prev) => ({ ...prev, [post.id]: false }));
      } catch {
        setError(t.errorGeneric);
      } finally {
        setTranslatingId(null);
      }
    },
    [t.errorGeneric, translations]
  );

  // Automatically run the translation pipeline when opening a Pitaara moment (voice OR text)
  // that doesn't already have a cached translation for the user's preferred language.
  useEffect(() => {
    if (stage !== "moment") return;
    const activeGroup = groups[groupIndex];
    const activePost = activeGroup?.posts[postIndex] ?? activeGroup?.posts[0];
    if (!activePost) return;
    if (!activePost.original_text && !activePost.audio_url) return;
    const existingTr = translations[activePost.id];
    if (existingTr?.text && (activePost.kind === "text" || existingTr.audio_url)) return;
    if (autoAttemptedRef.current.has(activePost.id)) return;
    if (showOriginalByPost[activePost.id]) return;
    if (
      activePost.original_language &&
      activePost.original_language !== "unknown" &&
      activePost.original_language.toLowerCase() === lang.toLowerCase()
    ) {
      return;
    }
    autoAttemptedRef.current.add(activePost.id);
    queueMicrotask(() => {
      void handleEnsureTranslated(activePost);
    });
  }, [
    groupIndex,
    groups,
    handleEnsureTranslated,
    lang,
    postIndex,
    showOriginalByPost,
    stage,
    translations,
  ]);

  async function handleToggleSave(post: RecapPost) {
    const currentlySaved =
      post.id in savedOverrides ? savedOverrides[post.id] : Boolean(post.saved_by_me);
    setSavingId(post.id);
    try {
      const res = currentlySaved
        ? await fetch(`/api/saves?post_id=${encodeURIComponent(post.id)}`, { method: "DELETE" })
        : await fetch("/api/saves", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ post_id: post.id }),
          });
      if (res.ok) {
        setSavedOverrides((prev) => ({ ...prev, [post.id]: !currentlySaved }));
      }
    } finally {
      setSavingId(null);
    }
  }

  function renderModals() {
    return (
      <RecordModal
        open={recordOpen}
        onClose={() => {
          setRecordOpen(false);
          setReplyTarget(null);
        }}
        defaultDeliveryMode={replyTarget ? "now" : "recap"}
        replyTo={replyTarget}
      />
    );
  }

  if (loading && circles.length === 0 && groups.length === 0) {
    return <Loading label={t.loading} />;
  }

  // ===== #Opening: Dark amber gradient, tilted Kalam parchis, wiggling 270x275 logo, #FFC22E button =====
  if (stage === "opening") {
    const groupLabel = activeCircle?.name || activeCircle?.type || t.pitaaraTitle;
    return (
      <div className="fixed inset-0 z-40 flex justify-center bg-black/40">
        <div className="pitaara-dark-wash flex min-h-dvh w-full max-w-[390px] flex-col overflow-hidden text-white">
          <main className="flex min-h-0 flex-1 flex-col justify-center gap-[32px] px-5 pt-4 pb-3">
            <div className="text-center">
              <h1 className="m-0 text-[28px] font-extrabold leading-[1.25] text-white">
                {t.kholoYourWeek}
              </h1>
              <p className="mt-2 text-[15px] leading-[1.5] text-white/72">
                {groupLabel} · {totalOpenedMoments}{" "}
                {totalOpenedMoments === 1 ? t.noteCountSingular : t.noteCountPlural}
              </p>
            </div>

            {groups.length > 0 ? (
              <div className="flex flex-none justify-center gap-[4px] py-[6px]">
                {groups.slice(0, 3).map((group, idx) => {
                  const first = group.posts[0];
                  const hasPhoto = Boolean(first?.photo_url);
                  const kind: ParchiKind =
                    first?.kind === "voice" ? "voice" : hasPhoto ? "photo" : "note";
                  return (
                    <Parchi
                      key={group.sender.id}
                      senderName={group.sender.name.split(/\s+/)[0] || group.sender.name}
                      title={deriveShortTeaserTitle(
                        first?.original_text,
                        first?.kind ?? "text",
                        hasPhoto
                      )}
                      kind={kind}
                      index={idx}
                      onClick={() => {
                        setGroupIndex(idx);
                        setPostIndex(0);
                        setStage("moment");
                      }}
                    />
                  );
                })}
              </div>
            ) : null}

            <div className="flex justify-center">
              <PitaaraLogoMark size="opening" wiggle />
            </div>
          </main>

          <div className="flex flex-none flex-col gap-[10px] px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
            <BigButton
              variant="amber"
              disabled={groups.length === 0}
              onClick={() => {
                setGroupIndex(0);
                setPostIndex(0);
                setStage("inside");
              }}
            >
              {t.openThePitaara}
            </BigButton>
            <BigButton
              variant="ghost"
              onClick={() => setStage("box")}
              className="text-white/80"
            >
              {t.back}
            </BigButton>
          </div>
          {renderModals()}
        </div>
      </div>
    );
  }

  // ===== #Inside: This week (1 of N), big 300px photo slot, prev/next arrows + avatars, sender card =====
  if (stage === "inside" && groups[groupIndex]) {
    const group = groups[groupIndex];
    const firstPost = group.posts[0];
    const senderFirst = group.sender.name.split(/\s+/)[0] || group.sender.name;

    return (
      <div className="flex min-h-[calc(100dvh-6rem)] flex-col">
        <header className="flex h-[72px] flex-none items-center gap-3">
          <h1 className="m-0 flex-1 text-[26px] font-extrabold text-[#1F1A1D]">
            This week
          </h1>
          <span className="text-[13px] font-medium text-[#554D52]">
            {groupIndex + 1} of {groups.length}
          </span>
        </header>

        <main className="flex min-h-0 flex-1 flex-col gap-[14px] pt-1 pb-3">
          <div className="flex min-h-[300px] flex-1 items-center justify-center overflow-hidden rounded-[22px] bg-[#E7DFD6] text-[15px] text-[#554D52]">
            {firstPost?.photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={firstPost.photo_url}
                alt={`${senderFirst}’s photo`}
                className="h-full w-full object-cover"
              />
            ) : (
              <span>{senderFirst}’s moment</span>
            )}
          </div>

          <div className="flex items-center justify-between">
            <button
              type="button"
              disabled={groupIndex === 0}
              onClick={() => {
                setGroupIndex((i) => Math.max(0, i - 1));
                setPostIndex(0);
              }}
              aria-label="Previous person"
              className="flex h-[44px] w-[44px] flex-none cursor-pointer items-center justify-center rounded-full border border-[#F1E6D6] bg-white p-0 text-[#1F1A1D] disabled:opacity-40"
            >
              <ChevronLeftIcon className="h-5 w-5" />
            </button>

            <div className="flex gap-[10px]">
              {groups.slice(0, 5).map((g, idx) => (
                <button
                  key={g.sender.id}
                  type="button"
                  onClick={() => {
                    setGroupIndex(idx);
                    setPostIndex(0);
                  }}
                  aria-label={g.sender.name}
                  className={`cursor-pointer rounded-full border-0 bg-transparent p-0 transition-transform ${
                    idx === groupIndex ? "ring-2 ring-[#B8430A] ring-offset-2" : "opacity-75"
                  }`}
                >
                  <AvatarCircle
                    name={g.sender.name}
                    photoUrl={g.sender.photo_url}
                    size="md"
                  />
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={groupIndex >= groups.length - 1}
              onClick={() => {
                setGroupIndex((i) => Math.min(groups.length - 1, i + 1));
                setPostIndex(0);
              }}
              aria-label="Next person"
              className="flex h-[44px] w-[44px] flex-none cursor-pointer items-center justify-center rounded-full border border-[#F1E6D6] bg-white p-0 text-[#1F1A1D] disabled:opacity-40"
            >
              <ChevronRightIcon className="h-5 w-5" />
            </button>
          </div>

          <div className="pitaara-card overflow-hidden">
            <div className="flex min-h-[68px] items-center gap-3 px-[14px]">
              <div className="min-w-0 flex-1 leading-[1.45]">
                <button
                  type="button"
                  onClick={() => openProfile(group.sender.username)}
                  className="block max-w-full cursor-pointer truncate border-0 bg-transparent p-0 text-left font-semibold text-[#1F1A1D]"
                >
                  {group.sender.name}
                </button>
                <div className="truncate text-[13px] text-[#554D52]">
                  {(firstPost && translations[firstPost.id]?.text) ||
                    firstPost?.original_text ||
                    "Voice moment"}
                </div>
              </div>
              {(() => {
                const insideAudioUrl = firstPost
                  ? translations[firstPost.id]?.audio_url || firstPost.audio_url
                  : null;
                return insideAudioUrl ? (
                  <AudioPlayer
                    src={insideAudioUrl}
                    variant="iconOnly"
                    tone="soft"
                    label={group.sender.name}
                  />
                ) : null;
              })()}
            </div>
          </div>
        </main>

        <div className="flex flex-none flex-col gap-[10px] pt-2 pb-4">
          <BigButton
            variant="secondary"
            onClick={() => {
              setPostIndex(0);
              setStage("moment");
            }}
          >
            Open this moment
          </BigButton>
        </div>

        {renderModals()}
      </div>
    );
  }

  // ===== #Moment =====
  if (stage === "moment" && groups[groupIndex]) {
    const group = groups[groupIndex];
    const post = group.posts[postIndex] ?? group.posts[0];
    const nextGroup = groups[groupIndex + 1] ?? null;
    const translated = post ? translations[post.id] : undefined;
    const showOriginal = post ? Boolean(showOriginalByPost[post.id]) : true;
    const activeText = translated && !showOriginal ? translated.text : post?.original_text;
    const activeAudioUrl =
      translated && !showOriginal && translated.audio_url
        ? translated.audio_url
        : post?.audio_url;
    const isSaved =
      post.id in savedOverrides ? savedOverrides[post.id] : Boolean(post.saved_by_me);
    const groupTitle = post?.circle?.name || activeCircle?.name || t.pitaaraTitle;
    const nextFirst = nextGroup?.sender.name.split(/\s+/)[0] || nextGroup?.sender.name;

    return (
      <>
        <MomentPlayer
          senderName={group.sender.name}
          senderUsername={group.sender.username}
          senderPhone={group.sender.phone}
          senderPhotoUrl={group.sender.photo_url}
          groupTitle={groupTitle}
          groupIndex={groupIndex}
          groupCount={groups.length}
          posts={group.posts}
          postIndex={postIndex}
          onSelectPostIndex={setPostIndex}
          activeText={activeText}
          activeAudioUrl={activeAudioUrl}
          isTranslated={Boolean(translated && !showOriginal)}
          translating={translatingId === post.id}
          isSaved={isSaved}
          saving={savingId === post.id}
          error={error}
          onClose={() => setStage("inside")}
          onShowTranslated={() => void handleEnsureTranslated(post)}
          onShowSlower={() => void handleEnsureTranslated(post, 0.75)}
          isSlowerNative={Boolean(
            !showOriginal &&
              translations[`${post.id}:pace:0.75`] &&
              translated?.audio_url === translations[`${post.id}:pace:0.75`]?.audio_url
          )}
          onShowOriginal={() =>
            setShowOriginalByPost((prev) => ({ ...prev, [post.id]: true }))
          }
          onToggleSave={() => void handleToggleSave(post)}
          onReply={() => {
            setReplyTarget({
              postId: post.id,
              circleId: post.circle_id,
              text: post.original_text,
            });
            setRecordOpen(true);
          }}
          onNext={() => {
            if (nextGroup) {
              setGroupIndex((i) => i + 1);
              setPostIndex(0);
            } else {
              setStage("end");
            }
          }}
          nextLabel={nextFirst ? `Next: ${nextFirst} ›` : "Finish ›"}
        />
        {renderModals()}
      </>
    );
  }

  // ===== #End: Solid #351503, white divided card with green Call circles, white CTA =====
  if (stage === "end") {
    return (
      <div className="fixed inset-0 z-40 flex justify-center bg-black/40">
        <div className="pitaara-dark-solid flex min-h-dvh w-full max-w-[390px] flex-col overflow-y-auto text-white">
          <main className="flex min-h-0 flex-1 flex-col justify-center gap-[28px] px-5 pt-6 pb-3">
            <div className="text-center">
              <h1 className="m-0 text-[28px] font-extrabold leading-[1.25] text-white">
                {t.thatsEveryonesWeek}
              </h1>
              <p className="mt-2 text-[15px] leading-[1.5] text-white/72">
                {t.heardSomethingMore}
              </p>
            </div>

            <div className="pitaara-card overflow-hidden">
              {groups.map((group, idx) => {
                const telHref = sanitizeTelHref(group.sender.phone);
                const first = group.posts[0];
                const snippet = deriveShortTeaserTitle(
                  first?.original_text,
                  first?.kind ?? "text",
                  Boolean(first?.photo_url)
                );
                return (
                  <div
                    key={group.sender.id}
                    className={`flex min-h-[68px] items-center gap-3 px-[14px] ${
                      idx > 0 ? "border-t border-[#F1E6D6]" : ""
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openProfile(group.sender.username)}
                      aria-label={`Open ${group.sender.name}’s profile`}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 border-0 bg-transparent p-0 text-left"
                    >
                      <AvatarCircle
                        name={group.sender.name}
                        photoUrl={group.sender.photo_url}
                      />
                      <div className="min-w-0 flex-1 leading-[1.45]">
                        <div className="truncate font-semibold text-[#1F1A1D]">
                          {group.sender.name}
                        </div>
                        <div className="truncate text-[13px] text-[#554D52]">
                          {snippet}
                        </div>
                      </div>
                    </button>
                    {telHref ? (
                      <a
                        href={telHref}
                        aria-label={t.callName(group.sender.name)}
                        className="flex h-[44px] w-[44px] flex-none items-center justify-center rounded-full border border-[#E6F2D5] bg-[#E6F2D5] text-[#2F6B1F]"
                      >
                        <PhoneIcon className="h-[18px] w-[18px]" />
                      </a>
                    ) : (
                      <span className="flex h-[44px] w-[44px] flex-none items-center justify-center rounded-full border border-[#F1E6D6] bg-[#F3EEE9] text-[#9A9195]">
                        <PhoneIcon className="h-[18px] w-[18px]" />
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </main>

          <div className="flex flex-none flex-col gap-[10px] px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
            <BigButton
              variant="whiteDark"
              onClick={() => {
                setReplyTarget(null);
                setRecordOpen(true);
              }}
            >
              {t.addMomentNextWeek}
            </BigButton>
            <Link href="/home" className="block">
              <BigButton variant="ghost" className="text-white">
                {t.backToHome}
              </BigButton>
            </Link>
          </div>
          {renderModals()}
        </div>
      </div>
    );
  }

  // ===== #Box =====
  return (
    <div className="flex min-h-[calc(100dvh-6rem)] flex-col">
      <header className="flex h-[72px] flex-none items-center gap-3">
        <h1 className="m-0 flex-1 text-[26px] font-extrabold text-[#1F1A1D]">
          {t.pitaaraTitle}
        </h1>
      </header>

      {circles.length > 0 ? (
        <div
          role="tablist"
          aria-label="Choose group"
          className="mb-3 flex flex-none gap-2 overflow-x-auto pb-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCircleId === ""}
            onClick={() => setSelectedCircleId("")}
            className={`shrink-0 cursor-pointer rounded-full px-3.5 py-2 text-[13px] font-semibold transition-colors ${
              selectedCircleId === ""
                ? "border-0 bg-[#351503] text-white"
                : "border border-[#F1E6D6] bg-white text-[#554D52]"
            }`}
          >
            {t.allCircles}
          </button>
          {circles.map((c) => {
            const active = selectedCircleId === c.id;
            return (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCircleId(c.id)}
                className={`shrink-0 cursor-pointer rounded-full px-3.5 py-2 text-[13px] font-semibold transition-colors ${
                  active
                    ? "border-0 bg-[#351503] text-white"
                    : "border border-[#F1E6D6] bg-white text-[#554D52]"
                }`}
              >
                {c.name || c.type}
              </button>
            );
          })}
        </div>
      ) : null}

      {error ? <Message tone="error">{error}</Message> : null}

      <main className="flex min-h-0 flex-1 flex-col justify-center gap-5 pt-1 pb-3">
        <div className="flex justify-center">
          <PitaaraLogoMark size="box" wiggle />
        </div>

        <div className="text-center">
          <h1 className="m-0 text-[28px] font-extrabold leading-[1.25] text-[#1F1A1D]">
            {totalWaiting > 0
              ? t.momentsInside(totalWaiting)
              : totalOpenedMoments > 0
              ? t.parchisReady(totalOpenedMoments)
              : t.boxEmpty}
          </h1>
          <p className="mt-2 text-[15px] leading-[1.5] text-[#1F1A1D]/72">
            {activeCircle
              ? totalWaiting > 0
                ? t.sealedUntil(
                    formatRecapShort(activeCircle.recap_day, activeCircle.recap_time)
                  )
                : t.opensLabel(
                    formatRecapShort(activeCircle.recap_day, activeCircle.recap_time)
                  )
              : t.noRecapYet}
          </p>
        </div>

        {boxParchis.length > 0 ? (
          <div className="flex flex-none justify-center gap-[4px] py-[6px]">
            {boxParchis.map((p, idx) => (
              <Parchi
                key={p.key}
                senderName={p.senderName}
                title={p.title}
                kind={p.kind}
                index={idx}
                onClick={
                  totalWaiting === 0 && groups.length > 0
                    ? () => {
                        setGroupIndex(idx);
                        setPostIndex(0);
                        setStage("moment");
                      }
                    : undefined
                }
              />
            ))}
          </div>
        ) : null}
      </main>

      <div className="flex flex-none flex-col gap-[10px] pt-3 pb-4">
        <BigButton
          variant="primary"
          onClick={() => {
            if (groups.length > 0 && totalWaiting === 0) {
              setStage("opening");
            } else {
              setReplyTarget(null);
              setRecordOpen(true);
            }
          }}
        >
          {groups.length > 0 && totalWaiting === 0 ? t.openThePitaara : t.addMoment}
        </BigButton>

        {(() => {
          const canOpenNow = selectedCircleId
            ? Boolean(activeCircle && activeCircle.is_creator && activeCircle.waiting_count > 0)
            : circles.some((c) => c.is_creator && c.waiting_count > 0);
          return (
            <>
              {canOpenNow ? (
                <BigButton
                  variant="ghost"
                  disabled={openingDemo}
                  onClick={() => void handleOpenNowDemo()}
                  className="text-[#1F1A1D]"
                >
                  {openingDemo ? t.opening : t.openNowDemo}
                </BigButton>
              ) : null}
              {groups.length > 0 ? (
                <BigButton
                  variant="ghost"
                  onClick={() => setStage("inside")}
                  className="text-[#1F1A1D]"
                >
                  {t.seeThisWeek}
                </BigButton>
              ) : null}
            </>
          );
        })()}
      </div>

      {renderModals()}
    </div>
  );
}
