"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { PhoneIcon } from "@/components/Icons";
import { Loading } from "@/components/Loading";
import { Message } from "@/components/Message";
import { MomentPlayer } from "@/components/MomentPlayer";
import { Parchi, type ParchiKind } from "@/components/Parchi";
import { AvatarCircle, PitaaraLogoMark } from "@/components/PitaaraArt";
import { useI18n } from "@/components/I18nProvider";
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

type ViewStage = "box" | "opening" | "moment" | "end";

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

  // Honest teaser parchis: never leak unreleased text before release_at
  const boxParchis = useMemo(() => {
    if (totalWaiting > 0) {
      const count = Math.min(3, totalWaiting);
      return Array.from({ length: count }).map((_, idx) => ({
        key: `sealed-${idx}`,
        senderName: lang === "hi" ? "परिवार" : "Circle",
        title: lang === "hi" ? "बंद पर्ची" : "Sealed slip",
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
  }, [groups, lang, totalWaiting]);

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
      const data = (await res.json()) as { opened_count?: number; error?: string };
      if (!res.ok) {
        setError(data.error ?? t.errorGeneric);
        return;
      }
      await loadRecap(selectedCircleId);
      setStage("opening");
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
        [post.id]: { ...data.translation!, cached: Boolean(data.cached) },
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

  // ===== DARK OPENING SCREEN (#2E121F): Logo scales up, parchis fly out one by one =====
  if (stage === "opening") {
    const groupLabel = activeCircle?.name || activeCircle?.type || t.pitaaraTitle;
    return (
      <div className="fixed inset-0 z-40 flex justify-center bg-desktop-bg/85">
        <div className="flex min-h-dvh w-full max-w-[390px] flex-col justify-between bg-dark px-5 pt-10 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] text-white">
          <div className="text-center space-y-2 animate-pitaara-slide-in">
            <h1 className="font-title text-[28px] font-bold leading-[1.2] tracking-[-0.02em] text-white">
              {lang === "hi" ? "खोलो! इस हफ़्ते की यादें" : "Kholo! Your week is here"}
            </h1>
            <p className="text-sm text-dark-muted">
              {groupLabel} · {totalOpenedMoments}{" "}
              {totalOpenedMoments === 1 ? "parchi" : "parchis"}
            </p>
          </div>

          <div className="flex flex-1 flex-col items-center justify-center gap-8 py-6">
            {/* Parchis fly out one by one — tap any parchi to flip into that moment */}
            {groups.length > 0 ? (
              <div className="flex flex-wrap items-stretch justify-center gap-2.5">
                {groups.slice(0, 6).map((group, idx) => {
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
                      animateFlyOut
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

            {/* Real logo scaling up cleanly */}
            <PitaaraLogoMark size="lg" className="animate-pitaara-logo-open" />
          </div>

          <div className="space-y-2.5">
            <BigButton
              variant="amber"
              disabled={groups.length === 0}
              onClick={() => {
                setGroupIndex(0);
                setPostIndex(0);
                setStage("moment");
              }}
            >
              {lang === "hi" ? "पिटारा खोलें" : "Open the Pitaara"}
            </BigButton>
            <button
              type="button"
              onClick={() => setStage("box")}
              className="flex h-10 w-full cursor-pointer items-center justify-center text-sm font-semibold text-dark-muted hover:text-white"
            >
              {t.back}
            </button>
          </div>
          {renderModals()}
        </div>
      </div>
    );
  }

  // ===== MOMENT PLAYER (flips in from tapped parchi) =====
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

    return (
      <>
        <MomentPlayer
          senderName={group.sender.name}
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
          onClose={() => setStage("box")}
          onToggleTranslate={() => void handleToggleTranslate(post)}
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
          nextLabel={nextGroup ? t.nextPerson(nextGroup.sender.name) : t.finishRecap}
        />
        {renderModals()}
      </>
    );
  }

  // ===== DARK END SCREEN (#2E121F) =====
  if (stage === "end") {
    const nextWhen = activeCircle
      ? formatRecapShort(activeCircle.recap_day, activeCircle.recap_time)
      : "Sunday, 6 pm";

    return (
      <div className="fixed inset-0 z-40 flex justify-center bg-desktop-bg/85">
        <div className="flex min-h-dvh w-full max-w-[390px] flex-col justify-between gap-6 overflow-y-auto bg-dark px-5 pt-10 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] text-white">
          <div className="space-y-6">
            <div className="space-y-2 text-center animate-pitaara-slide-in">
              <h1 className="font-title text-[28px] font-bold leading-[1.2] tracking-[-0.02em] text-white">
                {t.thatsEveryonesWeek}
              </h1>
              <p className="text-[15px] text-dark-muted">
                {t.heardSomethingMore}
              </p>
            </div>

            <div className="divide-y divide-line overflow-hidden rounded-[20px] bg-surface text-ink">
              {groups.map((group) => {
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
                    className="flex items-center justify-between gap-3 px-4 py-3.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <AvatarCircle
                        name={group.sender.name}
                        photoUrl={group.sender.photo_url}
                      />
                      <div className="min-w-0">
                        <p className="truncate font-title text-[15px] font-bold text-ink">
                          {group.sender.name}
                        </p>
                        <p className="truncate text-xs text-muted">{snippet}</p>
                      </div>
                    </div>
                    {telHref ? (
                      <a
                        href={telHref}
                        aria-label={`${t.call} ${group.sender.name}`}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-green-soft text-green transition-opacity hover:opacity-85"
                      >
                        <PhoneIcon className="h-4 w-4" />
                      </a>
                    ) : (
                      <span className="rounded-[10px] bg-surface-muted px-2.5 py-1 text-[11px] font-semibold text-subtle">
                        {t.noPhone}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <p className="text-center text-xs font-medium text-dark-muted">
              {t.nextPitaaraOpens(nextWhen)}
            </p>
            <BigButton
              variant="amber"
              onClick={() => {
                setReplyTarget(null);
                setRecordOpen(true);
              }}
            >
              {t.addMomentNextWeek}
            </BigButton>
            <Link
              href="/home"
              className="flex h-10 w-full items-center justify-center text-sm font-semibold text-dark-muted hover:text-white"
            >
              {t.backToHome}
            </Link>
          </div>
          {renderModals()}
        </div>
      </div>
    );
  }

  // ===== BOX OVERVIEW (#FAF8F4 light) =====
  return (
    <div className="space-y-6 animate-pitaara-slide-in">
      <header className="space-y-3 pt-1">
        <h1 className="font-title text-[26px] font-bold leading-tight tracking-[-0.025em] text-ink">
          {t.pitaaraTitle}
        </h1>

        {circles.length > 0 ? (
          <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
            <button
              type="button"
              onClick={() => setSelectedCircleId("")}
              className={`shrink-0 cursor-pointer rounded-[12px] px-3.5 py-2 text-xs font-bold transition-colors ${
                selectedCircleId === ""
                  ? "bg-ink text-white"
                  : "border border-line bg-surface text-muted hover:text-ink"
              }`}
            >
              All circles
            </button>
            {circles.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCircleId(c.id)}
                className={`shrink-0 cursor-pointer rounded-[12px] px-3.5 py-2 text-xs font-bold transition-colors ${
                  selectedCircleId === c.id
                    ? "bg-plum text-white"
                    : "border border-line bg-surface text-muted hover:text-ink"
                }`}
              >
                {c.name || c.type}
              </button>
            ))}
          </div>
        ) : null}
      </header>

      {error ? <Message tone="error">{error}</Message> : null}

      {/* Real logo in cream frame + honest count + teaser parchis */}
      <div className="flex flex-col items-center gap-5 py-2 text-center">
        <PitaaraLogoMark size="lg" />

        <div>
          <h2 className="font-title text-[28px] font-bold leading-[1.2] tracking-[-0.025em] text-ink">
            {totalWaiting > 0
              ? `${totalWaiting} ${totalWaiting === 1 ? "parchi" : "parchis"} inside`
              : totalOpenedMoments > 0
              ? `${totalOpenedMoments} ${totalOpenedMoments === 1 ? "parchi" : "parchis"} ready`
              : lang === "hi"
              ? "पिटारा अभी खाली है"
              : "The box is empty"}
          </h2>
          <p className="mt-1.5 text-[14px] text-muted">
            {activeCircle
              ? totalWaiting > 0
                ? `Sealed until ${formatRecapShort(activeCircle.recap_day, activeCircle.recap_time)}`
                : t.opensLabel(formatRecapShort(activeCircle.recap_day, activeCircle.recap_time))
              : t.noRecapYet}
          </p>
        </div>

        {boxParchis.length > 0 ? (
          <div className="flex items-stretch justify-center gap-2 py-2">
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
      </div>

      {/* Single primary action + secondary */}
      <div className="space-y-2.5">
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
          {groups.length > 0 && totalWaiting === 0 ? t.tapToOpen : t.addMoment}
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
          <BigButton variant="secondary" onClick={() => setStage("opening")}>
            {t.seeTheRecap}
          </BigButton>
        ) : null}
      </div>

      {renderModals()}
    </div>
  );
}
