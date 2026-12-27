"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { BigButton } from "@/components/BigButton";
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

  // Per-post cached translations fetched lazily on tap
  const [translations, setTranslations] = useState<Record<string, TranslationData>>({});
  const [showOriginalByPost, setShowOriginalByPost] = useState<Record<string, boolean>>({});
  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedOverrides, setSavedOverrides] = useState<Record<string, boolean>>({});

  // Modals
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
        if (!circleIdValue && data.circles && data.circles.length > 0 && !selectedCircleId) {
          // Keep "" = all, or pick first if only 1
        }
      } catch {
        setError(t.errorGeneric);
      } finally {
        setLoading(false);
      }
    },
    [selectedCircleId, t.errorGeneric]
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
        <p className="text-base font-bold text-muted">{t.loading}</p>
      </div>
    );
  }

  // ===== STAGE: READY (div-3.png) =====
  if (stage === "ready") {
    const groupLabel = activeCircle?.name || activeCircle?.type || t.pitaaraTitle;
    return (
      <div className="flex min-h-[calc(100dvh-7rem)] flex-col items-center justify-center gap-5 text-center">
        <h1 className="font-heading text-4xl text-plum">{t.readyTitle}</h1>
        <p className="text-base font-bold text-ink">
          {groupLabel} · {t.momentsInside(totalOpenedMoments)}
        </p>

        <button
          type="button"
          onClick={startOpeningSequence}
          aria-label={t.tapToOpen}
          className="my-4 transition hover:scale-105 active:scale-95"
        >
          <ClosedBoxArt className="h-56 w-60 animate-pitaara-wobble" />
        </button>

        <BigButton variant="primary" onClick={startOpeningSequence}>
          {t.tapToOpen}
        </BigButton>

        <button
          type="button"
          onClick={() => setStage("box")}
          className="text-sm font-bold text-muted underline underline-offset-4"
        >
          {t.back}
        </button>
        {renderModals()}
      </div>
    );
  }

  // ===== STAGE: OPENING ANIMATION (03 -> 04 -> 05 frames) =====
  if (stage === "opening") {
    return (
      <div className="relative -mx-4 -mt-6 flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-cream px-6">
        <svg
          viewBox="0 0 220 180"
          className="pointer-events-none absolute top-0 right-0 h-44 w-52"
          fill="none"
          aria-hidden="true"
        >
          <path d="M40 0 C50 60 110 80 155 110 C185 130 205 150 220 175 L220 0 Z" fill="#FDB022" />
        </svg>

        <OpenBoxArt stage={animPhase} className="h-72 w-72" />

        <svg
          viewBox="0 0 390 90"
          className="pointer-events-none absolute right-0 bottom-0 left-0 h-20 w-full"
          preserveAspectRatio="none"
          fill="none"
          aria-hidden="true"
        >
          <path d="M180 90 C240 40 315 10 390 35 L390 90 Z" fill="#3D7A2C" />
          <path d="M0 40 C90 -5 180 75 280 55 C330 45 365 55 390 50 L390 90 L0 90 Z" fill="#A0215F" />
        </svg>
      </div>
    );
  }

  // ===== STAGE: LOOK WHAT'S INSIDE (div-2.png) =====
  if (stage === "inside") {
    return (
      <div className="flex min-h-[calc(100dvh-7rem)] flex-col items-center justify-center gap-5">
        <h1 className="text-center font-heading text-4xl text-plum">
          {t.lookWhatsInside}
        </h1>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/logo.png"
          alt="Pitaara"
          className="h-48 w-48 object-contain"
        />

        <div className="w-full space-y-2.5">
          {groups.map((group, idx) => {
            const snippet = group.posts[0]?.original_text || "Voice moment";
            return (
              <button
                key={group.sender.id}
                type="button"
                onClick={() => {
                  setGroupIndex(idx);
                  setPostIndex(0);
                  setStage("moment");
                }}
                className="pitaara-card flex w-full items-center gap-3.5 rounded-3xl px-4 py-3 text-left transition active:scale-[0.99]"
              >
                <AvatarCircle
                  name={group.sender.name}
                  photoUrl={group.sender.photo_url}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-base font-bold text-ink">{group.sender.name}</p>
                  <p className="truncate text-sm text-muted">{snippet}</p>
                </div>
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

  // ===== STAGE: MOMENT PLAYER (div-1.png / div-10.png) =====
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
      <div className="flex min-h-[calc(100dvh-7rem)] flex-col justify-between gap-4">
        <div className="space-y-4">
          {/* Header matching div-1.png */}
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="font-heading text-3xl leading-tight text-plum">
                {lang === "hi"
                  ? `${group.sender.name} की याद`
                  : `${group.sender.name}'s moment`}
              </h1>
              <p className="text-sm font-semibold text-ink">
                {groupTitle} · {t.ofCount(groupIndex + 1, groups.length)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStage("box")}
              aria-label={t.close}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-xl font-bold text-ink shadow-sm"
            >
              ×
            </button>
          </div>

          {error ? <Message tone="error">{error}</Message> : null}

          {/* Photo or warm voice card */}
          {post.photo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={post.photo_url}
              alt={post.original_text || `${group.sender.name}'s photo`}
              className="h-64 w-full rounded-[28px] object-cover shadow-sm"
            />
          ) : (
            <div className="flex h-44 w-full flex-col items-center justify-center gap-2 rounded-[28px] bg-sand px-6 text-center">
              <AvatarCircle
                name={group.sender.name}
                photoUrl={group.sender.photo_url}
                size="lg"
              />
              <p className="text-sm font-bold text-ink">{group.sender.name}</p>
            </div>
          )}

          {/* Multi-moment dots for same person */}
          {group.posts.length > 1 ? (
            <div className="flex items-center justify-center gap-2">
              {group.posts.map((p, idx) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPostIndex(idx)}
                  aria-label={`Moment ${idx + 1}`}
                  className={`h-2.5 w-2.5 rounded-full border border-ink transition ${
                    idx === postIndex ? "bg-ink" : "bg-transparent"
                  }`}
                />
              ))}
            </div>
          ) : null}

          {/* Waveform audio player card */}
          {activeAudioUrl ? (
            <div className="pitaara-card rounded-3xl px-4 py-3.5">
              <AudioPlayer src={activeAudioUrl} variant="waveform" />
            </div>
          ) : null}

          {/* Transcript card with In my language / Original toggle */}
          {activeText ? (
            <div className="pitaara-card space-y-3 rounded-3xl p-5">
              <p className="whitespace-pre-wrap text-lg font-medium leading-relaxed text-ink">
                {activeText}
              </p>
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => void handleToggleTranslate(post)}
                  disabled={translatingId === post.id}
                  className="text-sm font-bold text-plum underline underline-offset-4 disabled:opacity-60"
                >
                  {translatingId === post.id
                    ? t.translating
                    : translated && !showOriginal
                    ? t.seeOriginal
                    : t.inMyLanguage}
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleSave(post)}
                  disabled={savingId === post.id}
                  className={`rounded-full px-3.5 py-1 text-xs font-bold transition ${
                    isSaved
                      ? "bg-marigold/40 text-ink"
                      : "bg-primary-soft text-plum"
                  }`}
                >
                  {isSaved ? t.saved : t.save}
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {/* Action row matching div-1.png */}
        <div className="space-y-2.5 pt-2">
          <div className="grid grid-cols-2 gap-3">
            <BigButton
              variant="outline"
              onClick={() => {
                setReplyTarget({
                  postId: post.id,
                  circleId: post.circle_id,
                  text: post.original_text,
                });
                setRecordOpen(true);
              }}
            >
              {t.reply}
            </BigButton>
            {telHref ? (
              <a
                href={telHref}
                className="inline-flex min-h-[54px] w-full items-center justify-center rounded-full bg-plum px-4 text-base font-bold text-white shadow-sm transition active:scale-[0.98]"
              >
                {t.call} {group.sender.name}
              </a>
            ) : (
              <button
                type="button"
                disabled
                title={t.noPhone}
                className="inline-flex min-h-[54px] w-full cursor-not-allowed items-center justify-center rounded-full bg-plum/35 px-4 text-sm font-bold text-white"
              >
                {t.noPhone}
              </button>
            )}
          </div>

          <BigButton
            variant="outline"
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

  // ===== STAGE: ENDING SCREEN WITH CALL BUTTONS (div.png) =====
  if (stage === "end") {
    const nextWhen = activeCircle
      ? formatRecapShort(activeCircle.recap_day, activeCircle.recap_time)
      : "Sunday, 6 pm";

    return (
      <div className="flex min-h-[calc(100dvh-7rem)] flex-col items-center justify-between gap-4 text-center">
        <div className="w-full space-y-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.png"
            alt="Pitaara"
            className="mx-auto h-44 w-44 object-contain"
          />
          <h1 className="font-heading text-4xl leading-tight text-plum">
            {t.thatsEveryonesWeek}
          </h1>
          <p className="text-base font-medium text-ink">
            {t.heardSomethingMore}
          </p>

          <div className="space-y-2.5 pt-2">
            {groups.map((group) => {
              const telHref = sanitizeTelHref(group.sender.phone);
              return (
                <div
                  key={group.sender.id}
                  className="pitaara-card flex items-center justify-between gap-3 rounded-3xl px-4 py-3 text-left"
                >
                  <div className="flex items-center gap-3">
                    <AvatarCircle
                      name={group.sender.name}
                      photoUrl={group.sender.photo_url}
                    />
                    <span className="text-base font-bold text-ink">
                      {group.sender.name}
                    </span>
                  </div>
                  {telHref ? (
                    <a
                      href={telHref}
                      className="inline-flex min-h-[42px] items-center justify-center rounded-full bg-plum px-5 text-sm font-bold text-white shadow-sm active:scale-95"
                    >
                      {t.call}
                    </a>
                  ) : (
                    <span className="rounded-full bg-nav-bg/60 px-3.5 py-2 text-xs font-bold text-muted">
                      {t.noPhone}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="w-full space-y-3 pt-4">
          <p className="text-sm font-bold text-ink">
            {t.nextPitaaraOpens(nextWhen)}
          </p>
          <BigButton
            variant="green"
            onClick={() => {
              setReplyTarget(null);
              setRecordOpen(true);
            }}
          >
            {t.addMomentNextWeek}
          </BigButton>
          <Link
            href="/home"
            className="inline-block py-1 text-sm font-bold text-ink underline underline-offset-4"
          >
            {t.backToHome}
          </Link>
        </div>

        {renderModals()}
      </div>
    );
  }

  // ===== STAGE: BOX OVERVIEW (div-4.png) =====
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <h1 className="font-title text-4xl font-extrabold tracking-tight text-green">
          {t.pitaaraTitle}
        </h1>

        {circles.length > 0 ? (
          <select
            aria-label="Choose circle"
            value={selectedCircleId}
            onChange={(e) => setSelectedCircleId(e.target.value)}
            className="rounded-full bg-transparent pr-2 text-base font-bold text-ink focus:outline-none"
          >
            <option value="">All circles ▾</option>
            {circles.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name || c.type}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {error ? <Message tone="error">{error}</Message> : null}

      {/* Big Marigold Box Card matching div-4.png */}
      <div className="flex flex-col items-center justify-center rounded-[34px] bg-marigold px-6 py-8 text-center shadow-sm">
        {groups.length > 0 ? (
          <OpenBoxArt stage="full" className="h-48 w-52" />
        ) : (
          <ClosedBoxArt className="h-48 w-52" />
        )}

        <p className="mt-2 font-heading text-3xl text-ink">
          {t.momentsInside(totalWaiting > 0 ? totalWaiting : totalOpenedMoments)}
        </p>

        <p className="mt-1 text-sm font-bold text-ink">
          {activeCircle
            ? t.opensLabel(
                formatRecapShort(activeCircle.recap_day, activeCircle.recap_time)
              )
            : t.noRecapYet}
        </p>
      </div>

      <div className="space-y-3 pt-1">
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
          {groups.length > 0 && totalWaiting === 0 ? t.tapToOpen : t.addMoment}
        </BigButton>

        {activeCircle && activeCircle.is_creator && totalWaiting > 0 ? (
          <BigButton
            variant="outline"
            disabled={openingDemo}
            onClick={() => void handleOpenNowDemo()}
          >
            {openingDemo ? t.opening : t.openNowDemo}
          </BigButton>
        ) : groups.length > 0 ? (
          <BigButton
            variant="outline"
            onClick={() => setStage("ready")}
          >
            {t.seeTheRecap}
          </BigButton>
        ) : null}
      </div>

      {renderModals()}
    </div>
  );
}
