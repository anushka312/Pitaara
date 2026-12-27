"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { BigButton } from "@/components/BigButton";
import {
  BookmarkIcon,
  ChevronRightIcon,
  ClockIcon,
  CloseIcon,
  GlobeIcon,
  MessageIcon,
  PhoneIcon,
  PlusIcon,
  SparkleIcon,
} from "@/components/Icons";
import { Message } from "@/components/Message";
import { AvatarCircle, ClosedBoxArt, OpenBoxArt } from "@/components/PitaaraArt";
import { useI18n } from "@/components/I18nProvider";
import { RecordModal } from "@/components/record/RecordModal";
import { formatRecapShort, sanitizeTelHref } from "@/lib/format";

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
}

type ViewStage = "box" | "ready" | "opening" | "inside" | "moment" | "end";

export function RecapClient({
  initialCircleId,
}: {
  initialCircleId?: string | null;
}) {
  const { t, lang } = useI18n();
  const [selectedCircleId, setSelectedCircleId] = useState(initialCircleId ?? "");
  const [circles, setCircles] = useState<CircleSummary[]>([]);
  const [groups, setGroups] = useState<RecapGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [openingDemo, setOpeningDemo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [stage, setStage] = useState<ViewStage>("box");
  const [animPhase, setAnimPhase] = useState<"rays" | "contents" | "full">("rays");
  const [groupIndex, setGroupIndex] = useState(0);
  const [postIndex, setPostIndex] = useState(0);

  const [translations, setTranslations] = useState<Record<string, TranslationData>>({});
  const [showOriginalByPost, setShowOriginalByPost] = useState<Record<string, boolean>>({});
  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedOverrides, setSavedOverrides] = useState<Record<string, boolean>>({});

  const [recordOpen, setRecordOpen] = useState(false);
  const [replyTarget, setReplyTarget] = useState<{
    postId: string;
    circleId: string;
    text?: string | null;
  } | null>(null);

  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach(clearTimeout);
    };
  }, []);

  const loadRecap = useCallback(
    async (circleIdValue: string) => {
      setLoading(true);
      setError(null);
      try {
        const qs = circleIdValue
          ? `?circle_id=${encodeURIComponent(circleIdValue)}`
          : "";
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
        setCircles(data.circles ?? []);
        setGroups(data.groups ?? []);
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
    const qs = selectedCircleId
      ? `?circle_id=${encodeURIComponent(selectedCircleId)}`
      : "";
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
        setCircles(data.circles ?? []);
        setGroups(data.groups ?? []);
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

  function startOpeningSequence() {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    setAnimPhase("rays");
    setStage("opening");

    timersRef.current.push(
      setTimeout(() => setAnimPhase("contents"), 550),
      setTimeout(() => setAnimPhase("full"), 1050),
      setTimeout(() => setStage("inside"), 1900)
    );
  }

  async function handleOpenNowDemo() {
    if (!activeCircle) return;
    setOpeningDemo(true);
    setError(null);
    try {
      const res = await fetch("/api/recap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ circle_id: activeCircle.id }),
      });
      const data = (await res.json()) as {
        opened_count?: number;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? t.errorGeneric);
        return;
      }
      await loadRecap(selectedCircleId);
      setStage("ready");
    } catch {
      setError(t.errorGeneric);
    } finally {
      setOpeningDemo(false);
    }
  }

  async function handleToggleTranslate(post: RecapPost) {
    if (translations[post.id]) {
      setShowOriginalByPost((prev) => ({
        ...prev,
        [post.id]: !prev[post.id],
      }));
      return;
    }

    setTranslatingId(post.id);
    setError(null);
    try {
      const res = await fetch(`/api/posts/${post.id}/translation`);
      const data = (await res.json()) as {
        translation?: TranslationData;
        cached?: boolean;
        error?: string;
      };
      if (!res.ok || !data.translation) {
        setError(data.error ?? t.errorGeneric);
        return;
      }
      setTranslations((prev) => ({
        ...prev,
        [post.id]: {
          ...data.translation!,
          cached: Boolean(data.cached),
        },
      }));
      setShowOriginalByPost((prev) => ({ ...prev, [post.id]: false }));
    } catch {
      setError(t.errorGeneric);
    } finally {
      setTranslatingId(null);
    }
  }

  async function handleToggleSave(post: RecapPost) {
    const currentlySaved =
      post.id in savedOverrides ? savedOverrides[post.id] : Boolean(post.saved_by_me);
    setSavingId(post.id);
    try {
      const res = currentlySaved
        ? await fetch(`/api/saves?post_id=${encodeURIComponent(post.id)}`, {
            method: "DELETE",
          })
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
    return (
      <div className="flex min-h-[60dvh] items-center justify-center">
        <p className="text-sm font-bold text-muted">{t.loading}</p>
      </div>
    );
  }

  // ===== STAGE: READY =====
  if (stage === "ready") {
    const groupLabel = activeCircle?.name || activeCircle?.type || t.pitaaraTitle;
    return (
      <div className="relative flex min-h-[calc(100dvh-8rem)] flex-col items-center justify-center gap-6 text-center animate-pitaara-fade-up">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-marigold/30 blur-3xl"
        />
        <div className="relative z-10 space-y-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#6B3B00]">
            <SparkleIcon className="h-3.5 w-3.5 text-plum" />
            <span>{groupLabel}</span>
          </span>
          <h1 className="font-title text-[2.2rem] font-extrabold leading-[1.06] tracking-[-0.03em] text-ink">
            {t.readyTitle}
          </h1>
          <p className="text-sm font-semibold text-muted">
            {t.momentsInside(totalOpenedMoments)}
          </p>
        </div>

        <button
          type="button"
          onClick={startOpeningSequence}
          aria-label={t.tapToOpen}
          className="relative z-10 my-2 cursor-pointer transition hover:scale-105 active:scale-95"
        >
          <ClosedBoxArt className="h-60 w-64 animate-pitaara-wobble drop-shadow-[0_24px_30px_rgba(155,29,86,0.18)]" />
        </button>

        <div className="relative z-10 w-full space-y-3">
          <BigButton variant="primary" onClick={startOpeningSequence}>
            {t.tapToOpen}
          </BigButton>
          <button
            type="button"
            onClick={() => setStage("box")}
            className="cursor-pointer text-sm font-bold text-muted underline decoration-line-strong underline-offset-4 hover:text-ink"
          >
            {t.back}
          </button>
        </div>
        {renderModals()}
      </div>
    );
  }

  // ===== STAGE: OPENING ANIMATION =====
  if (stage === "opening") {
    return (
      <div className="relative -mx-5 -mt-5 -mb-32 flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-[#FFF6D6] via-cream to-[#FCECE4] px-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full bg-marigold/35 blur-3xl"
        />
        <OpenBoxArt stage={animPhase} className="relative z-10 h-72 w-72 drop-shadow-[0_22px_36px_rgba(155,29,86,0.18)]" />
        <svg
          viewBox="0 0 430 96"
          className="pointer-events-none absolute right-0 bottom-0 left-0 h-24 w-full"
          preserveAspectRatio="none"
          fill="none"
          aria-hidden="true"
        >
          <path d="M180 96 C250 40 340 8 430 34 L430 96 Z" fill="#1F5C35" />
          <path d="M0 44 C100 -4 195 78 305 56 C355 46 395 56 430 50 L430 96 L0 96 Z" fill="#9B1D56" />
        </svg>
      </div>
    );
  }

  // ===== STAGE: LOOK WHAT'S INSIDE =====
  if (stage === "inside") {
    return (
      <div className="flex min-h-[calc(100dvh-8rem)] flex-col items-center justify-center gap-6 animate-pitaara-fade-up">
        <div className="space-y-1.5 text-center">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-plum">
            Unboxed
          </p>
          <h1 className="font-title text-[2.1rem] font-extrabold tracking-[-0.03em] text-ink">
            {t.lookWhatsInside}
          </h1>
        </div>

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/logo.png"
          alt="Pitaara"
          className="h-44 w-44 object-contain drop-shadow-[0_16px_26px_rgba(155,29,86,0.16)] animate-pitaara-float"
        />

        <div className="w-full space-y-2.5">
          {groups.map((group, idx) => {
            const snippet = group.posts[0]?.original_text || "Voice moment";
            return (
              <button
                key={group.sender.id}
                type="button"
                style={{ animationDelay: `${idx * 65}ms` }}
                onClick={() => {
                  setGroupIndex(idx);
                  setPostIndex(0);
                  setStage("moment");
                }}
                className="pitaara-card-interactive animate-pitaara-fade-up flex w-full cursor-pointer items-center justify-between gap-3 rounded-[24px] px-4 py-3.5 text-left"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <AvatarCircle
                    name={group.sender.name}
                    photoUrl={group.sender.photo_url}
                  />
                  <div className="min-w-0">
                    <p className="truncate font-title text-[16px] font-bold text-ink">
                      {group.sender.name}
                    </p>
                    <p className="truncate text-[13px] font-medium text-muted">
                      {snippet}
                    </p>
                  </div>
                </div>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-plum">
                  <ChevronRightIcon className="h-4 w-4" />
                </span>
              </button>
            );
          })}
        </div>

        <BigButton
          variant="primary"
          onClick={() => {
            setGroupIndex(0);
            setPostIndex(0);
            setStage("moment");
          }}
        >
          {t.seeTheRecap}
        </BigButton>
        {renderModals()}
      </div>
    );
  }

  // ===== STAGE: STORY MOMENT PLAYER =====
  if (stage === "moment" && groups[groupIndex]) {
    const group = groups[groupIndex];
    const post = group.posts[postIndex] ?? group.posts[0];
    const nextGroup = groups[groupIndex + 1] ?? null;
    const translated = post ? translations[post.id] : undefined;
    const showOriginal = post ? Boolean(showOriginalByPost[post.id]) : true;
    const activeText =
      translated && !showOriginal ? translated.text : post?.original_text;
    const activeAudioUrl =
      translated && !showOriginal && translated.audio_url
        ? translated.audio_url
        : post?.audio_url;
    const telHref = sanitizeTelHref(group.sender.phone);
    const isSaved =
      post.id in savedOverrides ? savedOverrides[post.id] : Boolean(post.saved_by_me);
    const groupTitle =
      post?.circle?.name || activeCircle?.name || t.pitaaraTitle;

    return (
      <div className="flex min-h-[calc(100dvh-8rem)] flex-col justify-between gap-5 animate-pitaara-fade-up">
        <div className="space-y-4">
          {/* Wrapped-style top progress bars */}
          <div className="flex gap-1.5 pt-1">
            {groups.map((g, idx) => (
              <span
                key={g.sender.id}
                className="h-1 flex-1 overflow-hidden rounded-full bg-ink/12"
              >
                <span
                  className={`block h-full rounded-full bg-plum transition-all duration-300 ${
                    idx <= groupIndex ? "w-full" : "w-0"
                  }`}
                />
              </span>
            ))}
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <AvatarCircle
                name={group.sender.name}
                photoUrl={group.sender.photo_url}
                size="md"
              />
              <div className="min-w-0">
                <h1 className="truncate font-title text-[1.45rem] font-extrabold leading-tight tracking-[-0.025em] text-ink">
                  {lang === "hi"
                    ? `${group.sender.name} की याद`
                    : `${group.sender.name}'s moment`}
                </h1>
                <p className="text-xs font-semibold text-muted">
                  {groupTitle} · {t.ofCount(groupIndex + 1, groups.length)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setStage("box")}
              aria-label={t.close}
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-white text-ink shadow-xs transition hover:text-plum active:scale-95"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>

          {error ? <Message tone="error">{error}</Message> : null}

          {/* Polaroid photo or warm portrait card */}
          {post.photo_url ? (
            <div className="pitaara-polaroid rounded-[28px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={post.photo_url}
                alt={post.original_text || `${group.sender.name}'s photo`}
                className="h-64 w-full rounded-[20px] object-cover"
              />
            </div>
          ) : (
            <div className="relative flex h-44 w-full flex-col items-center justify-center gap-2.5 overflow-hidden rounded-[28px] border border-white/60 bg-gradient-to-br from-[#FDE7BA] via-[#F9C6B8] to-[#F4AEC7] px-6 text-center shadow-[0_14px_30px_-14px_rgba(155,29,86,0.22)]">
              <AvatarCircle
                name={group.sender.name}
                photoUrl={group.sender.photo_url}
                size="lg"
                className="ring-4 ring-white/80 shadow-md"
              />
              <p className="font-title text-base font-extrabold text-ink">
                {group.sender.name}
              </p>
            </div>
          )}

          {/* Multi-moment dots */}
          {group.posts.length > 1 ? (
            <div className="flex items-center justify-center gap-2">
              {group.posts.map((p, idx) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPostIndex(idx)}
                  aria-label={`Moment ${idx + 1}`}
                  className={`h-2 cursor-pointer rounded-full transition-all ${
                    idx === postIndex ? "w-6 bg-plum" : "w-2 bg-ink/20"
                  }`}
                />
              ))}
            </div>
          ) : null}

          {/* Audio waveform card */}
          {activeAudioUrl ? (
            <div className="pitaara-card rounded-[24px] px-4 py-3.5">
              <AudioPlayer src={activeAudioUrl} variant="waveform" />
            </div>
          ) : null}

          {/* Transcript card */}
          {activeText ? (
            <div className="pitaara-card space-y-4 rounded-[26px] p-5">
              <p className="whitespace-pre-wrap text-[17px] font-medium leading-relaxed text-ink">
                {activeText}
              </p>
              <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
                <button
                  type="button"
                  onClick={() => void handleToggleTranslate(post)}
                  disabled={translatingId === post.id}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-primary-soft px-3.5 py-1.5 text-xs font-bold text-plum transition hover:bg-[#F3D5E4] disabled:opacity-60"
                >
                  <GlobeIcon className="h-3.5 w-3.5" />
                  <span>
                    {translatingId === post.id
                      ? t.translating
                      : translated && !showOriginal
                      ? t.seeOriginal
                      : t.inMyLanguage}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleSave(post)}
                  disabled={savingId === post.id}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    isSaved
                      ? "bg-accent-soft text-[#6B3B00]"
                      : "bg-surface-muted text-muted hover:text-ink"
                  }`}
                >
                  <BookmarkIcon filled={isSaved} className="h-3.5 w-3.5" />
                  <span>{isSaved ? t.saved : t.save}</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {/* Action stack */}
        <div className="space-y-2.5 pt-1">
          <div className="grid grid-cols-2 gap-2.5">
            <BigButton
              variant="secondary"
              onClick={() => {
                setReplyTarget({
                  postId: post.id,
                  circleId: post.circle_id,
                  text: post.original_text,
                });
                setRecordOpen(true);
              }}
            >
              <MessageIcon className="h-4 w-4" />
              <span>{t.reply}</span>
            </BigButton>
            {telHref ? (
              <a
                href={telHref}
                className="inline-flex min-h-[52px] w-full items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-b from-[#AE2261] to-[#8C184C] px-4 text-[14.5px] font-bold text-white shadow-[0_10px_24px_-10px_rgba(155,29,86,0.6)] transition active:scale-[0.98]"
              >
                <PhoneIcon className="h-4 w-4" />
                <span className="truncate">{t.call} {group.sender.name}</span>
              </a>
            ) : (
              <button
                type="button"
                disabled
                title={t.noPhone}
                className="inline-flex min-h-[52px] w-full cursor-not-allowed items-center justify-center rounded-2xl bg-surface-muted px-4 text-xs font-bold text-subtle"
              >
                {t.noPhone}
              </button>
            )}
          </div>

          <BigButton
            variant="amber"
            onClick={() => {
              if (nextGroup) {
                setGroupIndex((i) => i + 1);
                setPostIndex(0);
              } else {
                setStage("end");
              }
            }}
          >
            {nextGroup ? t.nextPerson(nextGroup.sender.name) : t.finishRecap}
          </BigButton>
        </div>

        {renderModals()}
      </div>
    );
  }

  // ===== STAGE: CELEBRATORY END SCREEN =====
  if (stage === "end") {
    const nextWhen = activeCircle
      ? formatRecapShort(activeCircle.recap_day, activeCircle.recap_time)
      : "Sunday, 6 pm";

    return (
      <div className="flex min-h-[calc(100dvh-8rem)] flex-col items-center justify-between gap-6 text-center animate-pitaara-fade-up">
        <div className="w-full space-y-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.png"
            alt="Pitaara"
            className="mx-auto h-40 w-40 object-contain drop-shadow-[0_16px_24px_rgba(155,29,86,0.16)]"
          />
          <div className="space-y-1.5">
            <h1 className="font-title text-[2rem] font-extrabold leading-tight tracking-[-0.03em] text-ink">
              {t.thatsEveryonesWeek}
            </h1>
            <p className="text-sm font-medium text-muted">
              {t.heardSomethingMore}
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            {groups.map((group) => {
              const telHref = sanitizeTelHref(group.sender.phone);
              return (
                <div
                  key={group.sender.id}
                  className="pitaara-card flex items-center justify-between gap-3 rounded-[24px] px-4 py-3 text-left"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <AvatarCircle
                      name={group.sender.name}
                      photoUrl={group.sender.photo_url}
                    />
                    <span className="truncate font-title text-[15.5px] font-bold text-ink">
                      {group.sender.name}
                    </span>
                  </div>
                  {telHref ? (
                    <a
                      href={telHref}
                      className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-plum px-4 text-xs font-bold text-white shadow-xs transition hover:bg-plum-hover active:scale-95"
                    >
                      <PhoneIcon className="h-3.5 w-3.5" />
                      <span>{t.call}</span>
                    </a>
                  ) : (
                    <span className="rounded-full bg-surface-muted px-3 py-1.5 text-[11px] font-bold text-subtle">
                      {t.noPhone}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="w-full space-y-3 pt-2">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3.5 py-1.5 text-xs font-bold text-[#6B3B00]">
            <ClockIcon className="h-3.5 w-3.5" />
            <span>{t.nextPitaaraOpens(nextWhen)}</span>
          </p>
          <BigButton
            variant="green"
            onClick={() => {
              setReplyTarget(null);
              setRecordOpen(true);
            }}
          >
            <PlusIcon className="h-4 w-4 stroke-[2.5]" />
            <span>{t.addMomentNextWeek}</span>
          </BigButton>
          <Link
            href="/home"
            className="inline-block py-1 text-sm font-bold text-muted underline decoration-line-strong underline-offset-4 hover:text-ink"
          >
            {t.backToHome}
          </Link>
        </div>

        {renderModals()}
      </div>
    );
  }

  // ===== STAGE: BOX OVERVIEW =====
  return (
    <div className="space-y-5 animate-pitaara-fade-up">
      <header className="space-y-3 pt-1">
        <div>
          <h1 className="font-title text-[2rem] font-extrabold leading-tight tracking-[-0.03em] text-ink">
            {t.pitaaraTitle}
          </h1>
          <p className="text-[13.5px] font-medium text-muted">
            Your weekly keepsake box, unboxed together
          </p>
        </div>

        {/* Sleek Horizontal Circle Filter Pills */}
        {circles.length > 0 ? (
          <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedCircleId("")}
              className={`shrink-0 cursor-pointer rounded-full px-4 py-2 text-xs font-bold transition ${
                selectedCircleId === ""
                  ? "bg-ink text-white shadow-xs"
                  : "border border-line-strong bg-white text-muted hover:text-ink"
              }`}
            >
              All circles
            </button>
            {circles.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCircleId(c.id)}
                className={`shrink-0 cursor-pointer rounded-full px-4 py-2 text-xs font-bold transition ${
                  selectedCircleId === c.id
                    ? "bg-plum text-white shadow-xs"
                    : "border border-line-strong bg-white text-muted hover:text-ink"
                }`}
              >
                {c.name || c.type}
              </button>
            ))}
          </div>
        ) : null}
      </header>

      {error ? <Message tone="error">{error}</Message> : null}

      {/* Hero Weekly Box Showcase */}
      <div className="pitaara-hero-box relative overflow-hidden rounded-[34px] px-6 py-8 text-center">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full bg-white/30 blur-2xl"
        />
        <div className="relative z-10 flex flex-col items-center">
          {groups.length > 0 ? (
            <OpenBoxArt stage="full" className="h-52 w-56 animate-pitaara-float drop-shadow-[0_18px_22px_rgba(92,48,0,0.18)]" />
          ) : (
            <ClosedBoxArt className="h-52 w-56 animate-pitaara-float drop-shadow-[0_18px_22px_rgba(92,48,0,0.18)]" />
          )}

          <p className="mt-2 font-title text-[1.9rem] font-extrabold tracking-[-0.03em] text-[#2D1700]">
            {t.momentsInside(totalWaiting > 0 ? totalWaiting : totalOpenedMoments)}
          </p>

          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/75 px-3.5 py-1.5 text-xs font-bold text-[#5A3200] backdrop-blur-sm">
            <ClockIcon className="h-3.5 w-3.5" />
            <span>
              {activeCircle
                ? t.opensLabel(
                    formatRecapShort(activeCircle.recap_day, activeCircle.recap_time)
                  )
                : t.noRecapYet}
            </span>
          </p>
        </div>
      </div>

      <div className="space-y-2.5 pt-1">
        <BigButton
          variant="primary"
          onClick={() => {
            if (groups.length > 0 && totalWaiting === 0) {
              setStage("ready");
            } else {
              setReplyTarget(null);
              setRecordOpen(true);
            }
          }}
        >
          {groups.length > 0 && totalWaiting === 0 ? (
            <span>{t.tapToOpen}</span>
          ) : (
            <>
              <PlusIcon className="h-4 w-4 stroke-[2.5]" />
              <span>{t.addMoment}</span>
            </>
          )}
        </BigButton>

        {activeCircle && activeCircle.is_creator && totalWaiting > 0 ? (
          <BigButton
            variant="secondary"
            disabled={openingDemo}
            onClick={() => void handleOpenNowDemo()}
          >
            {openingDemo ? t.opening : t.openNowDemo}
          </BigButton>
        ) : groups.length > 0 ? (
          <BigButton variant="secondary" onClick={() => setStage("ready")}>
            {t.seeTheRecap}
          </BigButton>
        ) : null}
      </div>

      {renderModals()}
    </div>
  );
}
