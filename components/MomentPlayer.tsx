"use client";

import { useMemo, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { BigButton } from "@/components/BigButton";
import { BookmarkIcon } from "@/components/Icons";
import { Message } from "@/components/Message";
import { AvatarCircle } from "@/components/PitaaraArt";
import { SegmentedToggle } from "@/components/SegmentedToggle";
import { useI18n } from "@/components/I18nProvider";
import { useProfileSheet } from "@/components/profile/ProfileProvider";
import { sanitizeTelHref, splitIntoSentences } from "@/lib/format";
import { getUiLanguageMeta } from "@/lib/i18n";

export interface MomentPlayerPost {
  id: string;
  circle_id: string;
  original_text: string | null;
  audio_url: string | null;
  photo_url: string | null;
  saved_by_me?: boolean;
}

/**
 * Exact Moment screen from pitaara-ui_(1).html:
 * - 310px photo slot (rounded 22px, #E7DFD6)
 * - Sender card with 44px avatar, #B8430A play/pause circle, 44px white save circle
 * - 19px transcript with #FCE8B0 active sentence highlight
 * - 3-way #FBE3D6/#351503 toggle: [My language] | Original | Slower
 * - 2-col Reply (white) + Call [Name] (chunky #B8430A)
 * - Next: [Name] › ghost button
 */
export function MomentPlayer({
  senderName,
  senderUsername,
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
  onShowTranslated,
  onShowOriginal,
  onShowSlower,
  isSlowerNative = false,
  onToggleSave,
  onReply,
  onNext,
  nextLabel,
}: {
  senderName: string;
  senderUsername?: string | null;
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
  onShowTranslated: () => void;
  onShowOriginal: () => void;
  onShowSlower?: () => void;
  isSlowerNative?: boolean;
  onToggleSave: () => void;
  onReply: () => void;
  onNext: () => void;
  nextLabel: string;
}) {
  const { lang, t } = useI18n();
  const { openProfile } = useProfileSheet();
  const [slowerPostId, setSlowerPostId] = useState<string | null>(null);
  const [progressRatio, setProgressRatio] = useState(0);
  const post = posts[postIndex] ?? posts[0];
  const telHref = sanitizeTelHref(senderPhone);
  const firstName = senderName.split(/\s+/)[0] || senderName;
  const activeLangMeta = getUiLanguageMeta(lang);

  const mode: "translated" | "original" | "slower" =
    isTranslated && slowerPostId === post?.id
      ? "slower"
      : isTranslated
      ? "translated"
      : "original";

  const sentences = useMemo(
    () => (activeText ? splitIntoSentences(activeText) : []),
    [activeText]
  );

  const activeSentenceIdx = useMemo(() => {
    if (!activeAudioUrl || progressRatio <= 0 || sentences.length === 0) return -1;
    return Math.min(sentences.length - 1, Math.floor(progressRatio * sentences.length));
  }, [activeAudioUrl, progressRatio, sentences.length]);

  const handleModeChange = (next: "translated" | "original" | "slower") => {
    if (next === "translated") {
      setSlowerPostId(null);
      onShowTranslated();
    } else if (next === "original") {
      setSlowerPostId(null);
      onShowOriginal();
    } else if (next === "slower") {
      setSlowerPostId(post?.id ?? null);
      onShowSlower?.();
    }
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <main className="flex min-h-0 flex-1 flex-col gap-3 pt-4 pb-2">
        {error ? <Message tone="error">{error}</Message> : null}

        <div
          onClick={onClose}
          className="flex min-h-[310px] flex-1 cursor-pointer items-center justify-center overflow-hidden rounded-[22px] bg-[#E7DFD6] text-[15px] text-[#554D52]"
        >
          {post?.photo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={post.photo_url}
              alt={post.original_text || `${senderName}'s photo`}
              className="h-full w-full object-cover"
            />
          ) : (
            <span>Photo</span>
          )}
        </div>

        {posts.length > 1 ? (
          <div className="flex items-center justify-center gap-2">
            {posts.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setProgressRatio(0);
                  onSelectPostIndex(idx);
                }}
                aria-label={`Moment ${idx + 1}`}
                className={`h-2 cursor-pointer rounded-full border-0 transition-all ${
                  idx === postIndex ? "w-6 bg-[#B8430A]" : "w-2 bg-[#F3D9C4]"
                }`}
              />
            ))}
          </div>
        ) : null}

        <div className="pitaara-card overflow-hidden">
          <div className="flex min-h-[68px] items-center gap-3 px-[14px]">
            {senderUsername ? (
              <button
                type="button"
                onClick={() => openProfile(senderUsername)}
                aria-label={`Open ${senderName}’s profile`}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 border-0 bg-transparent p-0 text-left"
              >
                <AvatarCircle name={senderName} photoUrl={senderPhotoUrl} size="md" />
                <div className="min-w-0 flex-1 leading-[1.45]">
                  <div className="truncate font-semibold text-[#1F1A1D]">
                    {senderName}
                  </div>
                  <div className="truncate text-[13px] text-[#554D52]">
                    {groupTitle} · {groupIndex + 1} of {groupCount}
                  </div>
                </div>
              </button>
            ) : (
              <>
                <AvatarCircle name={senderName} photoUrl={senderPhotoUrl} size="md" />
                <div className="min-w-0 flex-1 leading-[1.45]">
                  <div className="truncate font-semibold text-[#1F1A1D]">
                    {senderName}
                  </div>
                  <div className="truncate text-[13px] text-[#554D52]">
                    {groupTitle} · {groupIndex + 1} of {groupCount}
                  </div>
                </div>
              </>
            )}
            {activeAudioUrl ? (
              <AudioPlayer
                src={activeAudioUrl}
                variant="iconOnly"
                tone="primary"
                playbackRate={mode === "slower" && !isSlowerNative ? 0.75 : 1}
                onProgress={(ratio) => setProgressRatio(ratio)}
              />
            ) : null}
            <button
              type="button"
              onClick={onToggleSave}
              disabled={saving}
              aria-label={isSaved ? "Saved" : "Save moment"}
              className={`flex h-[44px] w-[44px] flex-none cursor-pointer items-center justify-center rounded-full border p-0 ${
                isSaved
                  ? "border-[#FFC22E] bg-[#FFC22E] text-[#2A0B1E]"
                  : "border-[#F1E6D6] bg-white text-[#1F1A1D]"
              }`}
            >
              <BookmarkIcon filled={isSaved} className="h-[18px] w-[18px]" />
            </button>
          </div>
        </div>

        {sentences.length > 0 ? (
          <p className="m-0 text-[19px] leading-[1.7] text-[#1F1A1D]">
            {sentences.map((sentence, idx) => (
              <span
                key={idx}
                className={idx === activeSentenceIdx ? "bg-[#FCE8B0]" : undefined}
              >
                {sentence}{" "}
              </span>
            ))}
          </p>
        ) : null}

        <SegmentedToggle
          ariaLabel="Playback mode"
          value={mode}
          onChange={handleModeChange}
          options={[
            {
              value: "translated",
              label: translating && mode === "translated" ? "…" : activeLangMeta.nativeName,
            },
            { value: "original", label: t.original },
            {
              value: "slower",
              label: translating && mode === "slower" ? "…" : t.slower,
            },
          ]}
        />
      </main>

      <div className="flex flex-none flex-col gap-[10px] pt-3 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
        <div className="grid grid-cols-2 gap-[10px]">
          <BigButton variant="secondary" onClick={onReply}>
            {t.reply}
          </BigButton>
          {telHref ? (
            <a href={telHref} className="block">
              <BigButton variant="primary">{t.callName(firstName)}</BigButton>
            </a>
          ) : (
            <BigButton variant="primary" disabled>
              {t.callName(firstName)}
            </BigButton>
          )}
        </div>
        <BigButton variant="ghost" onClick={onNext} className="text-[#1F1A1D]">
          {nextLabel}
        </BigButton>
      </div>
    </div>
  );
}
