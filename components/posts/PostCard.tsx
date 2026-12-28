"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { BigButton } from "@/components/BigButton";
import { BookmarkIcon, GlobeIcon, MessageIcon } from "@/components/Icons";
import { Message } from "@/components/Message";
import { AvatarCircle } from "@/components/PitaaraArt";
import { splitIntoSentences } from "@/lib/format";
import type { PostDelivery, PostKind, PostStatus } from "@/lib/types";

export interface PostItem {
  id: string;
  circle_id: string;
  sender_id: string;
  reply_to: string | null;
  kind: PostKind;
  original_text: string | null;
  original_language: string | null;
  delivery: PostDelivery;
  release_at: string | null;
  status: PostStatus;
  created_at: string;
  is_mine: boolean;
  saved_by_me?: boolean;
  sender: { id: string; name: string; username: string } | null;
  circle: { id: string; name: string | null; type: string } | null;
  reply_preview: { id: string; kind: string; original_text: string | null } | null;
  audio_url: string | null;
  photo_url: string | null;
}

interface TranslationResult {
  text: string;
  language: string;
  style: string;
  speech_pace: number;
  audio_url: string | null;
  cached: boolean;
  warning?: string | null;
}

export function PostCard({
  post,
  showCircleLink = false,
  onReply,
  onUpdated,
}: {
  post: PostItem;
  showCircleLink?: boolean;
  onReply?: (post: PostItem) => void;
  onUpdated?: () => Promise<void> | void;
}) {
  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState(post.original_text ?? "");
  const [draftDelivery, setDraftDelivery] = useState<PostDelivery>(post.delivery);
  const [savingEdit, setSavingEdit] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [saved, setSaved] = useState(Boolean(post.saved_by_me));
  const [togglingSave, setTogglingSave] = useState(false);
  const [translation, setTranslation] = useState<TranslationResult | null>(null);
  const [audioProgress, setAudioProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const sentences = useMemo(
    () => (post.original_text ? splitIntoSentences(post.original_text) : []),
    [post.original_text]
  );

  const activeSentenceIdx = useMemo(() => {
    if (!post.audio_url || audioProgress <= 0 || sentences.length === 0) return -1;
    return Math.min(sentences.length - 1, Math.floor(audioProgress * sentences.length));
  }, [audioProgress, post.audio_url, sentences.length]);

  async function handleSaveEdit() {
    setError(null);
    setSavingEdit(true);
    try {
      const response = await fetch("/api/posts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: post.id, original_text: draftText, delivery: draftDelivery }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Could not update draft.");
        return;
      }
      setEditing(false);
      await onUpdated?.();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleShare() {
    setError(null);
    setSharing(true);
    try {
      const response = await fetch(`/api/posts/${post.id}/share`, { method: "POST" });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Could not share this draft.");
        return;
      }
      await onUpdated?.();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setSharing(false);
    }
  }

  async function handleTranslate() {
    setError(null);
    setTranslating(true);
    try {
      const response = await fetch(`/api/posts/${post.id}/translation`);
      const data = (await response.json()) as {
        error?: string;
        cached?: boolean;
        warning?: string | null;
        translation?: {
          text: string;
          language: string;
          style: string;
          speech_pace: number;
          audio_url: string | null;
        };
      };
      if (!response.ok || !data.translation) {
        setError(data.error ?? "Could not translate this moment.");
        return;
      }
      setTranslation({
        ...data.translation,
        cached: Boolean(data.cached),
        warning: data.warning ?? null,
      });
    } catch {
      setError("Could not reach the server.");
    } finally {
      setTranslating(false);
    }
  }

  async function handleToggleSave() {
    setError(null);
    setTogglingSave(true);
    try {
      const response = saved
        ? await fetch(`/api/saves?post_id=${encodeURIComponent(post.id)}`, { method: "DELETE" })
        : await fetch("/api/saves", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ post_id: post.id }),
          });
      const data = (await response.json()) as { error?: string; saved?: boolean };
      if (!response.ok) {
        setError(data.error ?? "Could not update saved state.");
        return;
      }
      setSaved(Boolean(data.saved));
      await onUpdated?.();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setTogglingSave(false);
    }
  }

  const authorName = post.is_mine ? "You" : post.sender?.name ?? "Member";

  return (
    <article
      className={`pitaara-card space-y-3.5 p-4 ${
        post.status === "draft" ? "border-dashed border-marigold" : ""
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <AvatarCircle name={authorName} size="sm" />
          <div className="flex items-center gap-2 text-xs">
            <span className="font-title text-sm font-bold text-ink">{authorName}</span>
            {showCircleLink && post.circle ? (
              <Link
                href={`/chat/${post.circle.id}`}
                className="rounded-[10px] bg-surface-muted px-2 py-0.5 text-[11px] font-semibold text-muted hover:text-plum"
              >
                {post.circle.type === "direct" ? "Direct" : post.circle.name || post.circle.type}
              </Link>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] font-semibold">
          {post.status === "draft" ? (
            <span className="rounded-[10px] bg-cream px-2 py-0.5 text-ink">Draft</span>
          ) : null}
          {post.delivery === "recap" ? (
            <span className="rounded-[10px] bg-plum-soft px-2 py-0.5 text-plum">Weekly box</span>
          ) : null}
        </div>
      </div>

      {post.reply_preview ? (
        <div className="rounded-[12px] border-l-[3px] border-marigold bg-bg px-3 py-2 text-xs text-muted">
          Replying to:{" "}
          <span className="text-ink">
            {post.reply_preview.original_text
              ? post.reply_preview.original_text.slice(0, 90)
              : "Voice moment"}
          </span>
        </div>
      ) : null}

      {editing ? (
        <div className="space-y-3">
          <textarea
            rows={3}
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            className="pitaara-input w-full px-3.5 py-2.5 text-sm"
          />
          <div className="flex gap-2">
            {(["now", "recap"] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setDraftDelivery(option)}
                className={`cursor-pointer rounded-[12px] px-3 py-1.5 text-xs font-semibold ${
                  draftDelivery === option ? "bg-plum text-white" : "bg-surface-muted text-muted"
                }`}
              >
                {option === "now" ? "Send now" : "Weekly box"}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <BigButton fullWidth={false} disabled={savingEdit} onClick={handleSaveEdit}>
              {savingEdit ? "Saving..." : "Save edit"}
            </BigButton>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setDraftText(post.original_text ?? "");
                setDraftDelivery(post.delivery);
              }}
              className="cursor-pointer rounded-[12px] px-3 py-1.5 text-xs font-semibold text-muted hover:text-ink"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {post.photo_url ? (
            <div className="overflow-hidden rounded-[16px] border border-line bg-sand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={post.photo_url}
                alt={post.original_text || "Shared moment photo"}
                className="max-h-72 w-full object-cover"
              />
            </div>
          ) : null}
          {sentences.length > 0 ? (
            <p className="text-[15px] leading-relaxed text-ink">
              {sentences.map((s, idx) => (
                <span
                  key={idx}
                  className={`rounded-[5px] px-0.5 transition-colors ${
                    idx === activeSentenceIdx ? "bg-cream font-semibold" : ""
                  }`}
                >
                  {s}{" "}
                </span>
              ))}
            </p>
          ) : null}
          {post.audio_url ? (
            <div className="rounded-[16px] bg-bg p-2.5">
              <AudioPlayer
                src={post.audio_url}
                variant="waveform"
                onProgress={(ratio) => setAudioProgress(ratio)}
              />
            </div>
          ) : null}
        </div>
      )}

      {error ? <Message tone="error">{error}</Message> : null}

      {translation ? (
        <div className="space-y-2 rounded-[16px] border border-line bg-success-soft p-3.5 text-sm">
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-green">
            <span>
              {translation.language} · {translation.style} · {Number(translation.speech_pace).toFixed(1)}×
            </span>
            <span>{translation.cached ? "Cached" : "Fresh"}</span>
          </div>
          <p className="whitespace-pre-wrap leading-relaxed text-ink">{translation.text}</p>
          {translation.audio_url ? (
            <AudioPlayer src={translation.audio_url} variant="waveform" />
          ) : translation.warning ? (
            <p className="text-xs text-muted">{translation.warning}</p>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        {post.is_mine && post.status === "draft" && !editing ? (
          <>
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="cursor-pointer rounded-[12px] border border-line-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-muted"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={handleShare}
              disabled={sharing}
              className="cursor-pointer rounded-[12px] bg-plum px-3 py-1.5 text-xs font-semibold text-white hover:bg-plum-hover disabled:opacity-60"
            >
              {sharing ? "Sharing..." : "Share"}
            </button>
          </>
        ) : null}

        {post.original_text ? (
          <button
            type="button"
            onClick={handleTranslate}
            disabled={translating}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[12px] border border-line bg-bg px-3 py-1.5 text-xs font-semibold text-plum hover:border-line-strong disabled:opacity-60"
          >
            <GlobeIcon className="h-3.5 w-3.5" />
            <span>{translating ? "Translating..." : "In my language"}</span>
          </button>
        ) : null}

        <button
          type="button"
          onClick={handleToggleSave}
          disabled={togglingSave}
          className={`inline-flex cursor-pointer items-center gap-1 rounded-[12px] border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 ${
            saved
              ? "border-marigold bg-marigold text-ink"
              : "border-line bg-bg text-muted hover:text-ink"
          }`}
        >
          <BookmarkIcon filled={saved} className="h-3.5 w-3.5" />
          <span>{saved ? "Saved" : "Save"}</span>
        </button>

        {onReply ? (
          <button
            type="button"
            onClick={() => onReply(post)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-[12px] border border-line bg-bg px-3 py-1.5 text-xs font-semibold text-muted hover:text-ink"
          >
            <MessageIcon className="h-3.5 w-3.5" />
            <span>Reply</span>
          </button>
        ) : null}
      </div>
    </article>
  );
}
