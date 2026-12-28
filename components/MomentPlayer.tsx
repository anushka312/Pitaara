"use client";

import { useMemo, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { BigButton } from "@/components/BigButton";
import {
  BookmarkIcon,
  CloseIcon,
  GaugeIcon,
  GlobeIcon,
  PhoneIcon,
} from "@/components/Icons";
import { Message } from "@/components/Message";
import { AvatarCircle } from "@/components/PitaaraArt";
import { useI18n } from "@/components/I18nProvider";
import { parchiHexColor, sanitizeTelHref, splitIntoSentences } from "@/lib/format";

export interface MomentPlayerPost {
  id: string;
  circle_id: string;
  original_text: string | null;
  audio_url: string | null;
  photo_url: string | null;
  saved_by_me?: boolean;
}

export function MomentPlayer({
  senderName,
  senderPhone,
  senderPhotoUrl,
  groupTitle,
  groupIndex,
  groupCount,
  posts,
  postIndex,
  onSelectPostIndex,
  activeText,
  activeAudioUrl,
  isTranslated,
  translating,
  isSaved,
  saving,
  error,
  onClose,
  onToggleTranslate,
  onToggleSave,
  onReply,
  onNext,
  nextLabel,
}: {
  senderName: string;
  senderPhone: string | null;
  senderPhotoUrl: string | null;
  groupTitle: string;
  groupIndex: number;
  groupCount: number;
  posts: MomentPlayerPost[];
  postIndex: number;
  onSelectPostIndex: (idx: number) => void;
  activeText: string | null | undefined;
  activeAudioUrl: string | null | undefined;
  isTranslated: boolean;
  translating: boolean;
  isSaved: boolean;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onToggleTranslate: () => void;
  onToggleSave: () => void;
  onReply: () => void;
  onNext: () => void;
  nextLabel: string;
}) {
  const { t, lang } = useI18n();
  const [slowMode, setSlowMode] = useState(false);
  const [progressRatio, setProgressRatio] = useState(0);
  const post = posts[postIndex] ?? posts[0];
  const telHref = sanitizeTelHref(senderPhone);
  const senderColor = parchiHexColor(senderName);

  const sentences = useMemo(
    () => (activeText ? splitIntoSentences(activeText) : []),
    [activeText]
  );

  // Highlight active sentence smoothly as audio plays
  const activeSentenceIdx = useMemo(() => {
    if (!activeAudioUrl || progressRatio <= 0 || sentences.length === 0) return -1;
    return Math.min(sentences.length - 1, Math.floor(progressRatio * sentences.length));
  }, [activeAudioUrl, progressRatio, sentences.length]);

  const handleSelectPost = (idx: number) => {
    setProgressRatio(0);
    onSelectPostIndex(idx);
  };

  return (
    <div className="parchi-perspective flex min-h-[calc(100dvh-7rem)] flex-col justify-between gap-5">
      <div key={post?.id} className="parchi-flip-in space-y-4">
        {/* Progress bar */}
        <div className="flex items-center gap-3 pt-1">
          <div className="flex flex-1 gap-1.5">
            {Array.from({ length: Math.max(1, groupCount) }).map((_, idx) => (
              <span
                key={idx}
                className="h-1 flex-1 overflow-hidden rounded-full bg-line-strong"
              >
                <span
                  className={`block h-full rounded-full bg-plum transition-all duration-300 ${
                    idx <= groupIndex ? "w-full" : "w-0"
                  }`}
                />
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-surface text-ink hover:border-line-strong"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        {error ? <Message tone="error">{error}</Message> : null}

        {/* Photo slot or flat sender-coloured card */}
        {post?.photo_url ? (
          <div className="overflow-hidden rounded-[20px] border border-line bg-sand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={post.photo_url}
              alt={post.original_text || `${senderName}'s photo`}
              className="h-[260px] w-full object-cover"
            />
          </div>
        ) : (
          <div
            className="flex h-[180px] w-full flex-col items-center justify-center gap-3 rounded-[20px] px-6 text-center"
            style={{ backgroundColor: senderColor }}
          >
            <AvatarCircle name={senderName} photoUrl={senderPhotoUrl} size="lg" />
            <p className="font-title text-lg font-bold text-[#231519]">{senderName}</p>
          </div>
        )}

        {/* Multi-moment dots */}
        {posts.length > 1 ? (
          <div className="flex items-center justify-center gap-2">
            {posts.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleSelectPost(idx)}
                aria-label={`Moment ${idx + 1}`}
                className={`h-2 cursor-pointer rounded-full transition-all ${
                  idx === postIndex ? "w-6 bg-plum" : "w-2 bg-line-strong"
                }`}
              />
            ))}
          </div>
        ) : null}

        {/* Sender row + Save toggle */}
        <div className="pitaara-card flex items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <AvatarCircle name={senderName} photoUrl={senderPhotoUrl} size="md" />
            <div className="min-w-0">
              <h1 className="truncate font-title text-[17px] font-bold leading-tight text-ink">
                {lang === "hi" ? `${senderName} की याद` : senderName}
              </h1>
              <p className="truncate text-xs text-muted">
                {groupTitle} · {t.ofCount(groupIndex + 1, groupCount)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleSave}
            disabled={saving}
            aria-label={isSaved ? t.saved : t.save}
            className={`flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors ${
              isSaved
                ? "border-marigold bg-marigold text-ink"
                : "border-line bg-bg text-ink hover:border-line-strong"
            }`}
          >
            <BookmarkIcon filled={isSaved} className="h-4 w-4" />
          </button>
        </div>

        {/* Waveform audio player synced to transcript sentences */}
        {activeAudioUrl ? (
          <div className="pitaara-card px-4 py-3.5">
            <AudioPlayer
              src={activeAudioUrl}
              variant="waveform"
              playbackRate={slowMode ? 0.75 : 1}
              onProgress={(ratio) => setProgressRatio(ratio)}
            />
          </div>
        ) : null}

        {/* Transcript with live sentence highlight */}
        {sentences.length > 0 ? (
          <div className="pitaara-card space-y-4 p-5">
            <p className="text-[17px] font-medium leading-[1.6] text-ink">
              {sentences.map((sentence, idx) => (
                <span
                  key={idx}
                  className={`rounded-[6px] px-1 py-0.5 transition-colors duration-200 ${
                    idx === activeSentenceIdx ? "bg-cream text-ink font-semibold" : ""
                  }`}
                >
                  {sentence}{" "}
                </span>
              ))}
            </p>
            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
              <button
                type="button"
                onClick={onToggleTranslate}
                disabled={translating}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[12px] border border-line bg-bg px-3 text-xs font-semibold text-plum hover:border-line-strong disabled:opacity-50"
              >
                <GlobeIcon className="h-3.5 w-3.5" />
                <span>
                  {translating
                    ? t.translating
                    : isTranslated
                    ? t.seeOriginal
                    : t.inMyLanguage}
                </span>
              </button>
              {activeAudioUrl ? (
                <button
                  type="button"
                  onClick={() => setSlowMode((s) => !s)}
                  className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[12px] border px-3 text-xs font-semibold ${
                    slowMode
                      ? "border-plum bg-plum-soft text-plum"
                      : "border-line bg-bg text-ink hover:border-line-strong"
                  }`}
                >
                  <GaugeIcon className="h-3.5 w-3.5" />
                  <span>{slowMode ? t.normalSpeed : t.slower}</span>
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      {/* Bottom actions — one main Next CTA + secondary Reply / Call */}
      <div className="space-y-2.5 pt-2">
        <BigButton variant="primary" onClick={onNext}>
          {nextLabel}
        </BigButton>
        <div className="grid grid-cols-2 gap-2.5">
          <BigButton variant="secondary" onClick={onReply}>
            {t.reply}
          </BigButton>
          {telHref ? (
            <a
              href={telHref}
              className="inline-flex h-[50px] items-center justify-center gap-1.5 rounded-[17px] border border-line-strong bg-surface px-4 text-[15px] font-bold text-ink transition-colors hover:bg-surface-muted"
            >
              <PhoneIcon className="h-4 w-4 text-green" />
              <span className="truncate">{t.call}</span>
            </a>
          ) : (
            <button
              type="button"
              disabled
              className="inline-flex h-[50px] items-center justify-center rounded-[17px] border border-line bg-surface-muted px-4 text-xs font-semibold text-subtle"
            >
              {t.noPhone}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
