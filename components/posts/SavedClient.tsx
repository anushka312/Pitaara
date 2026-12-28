"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { BookmarkIcon, ChevronLeftIcon } from "@/components/Icons";
import { Message } from "@/components/Message";
import { AvatarCircle } from "@/components/PitaaraArt";
import { useI18n } from "@/components/I18nProvider";

interface SavedPost {
  id: string;
  circle_id: string;
  original_text: string | null;
  audio_url: string | null;
  photo_url: string | null;
  sender: { id: string; name: string; username: string } | null;
  circle: { id: string; name: string | null; type: string } | null;
}

export function SavedClient() {
  const { t } = useI18n();
  const [saves, setSaves] = useState<SavedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/saves")
      .then(async (res) => {
        const data = (await res.json()) as { saves?: SavedPost[]; error?: string };
        if (cancelled) return;
        if (!res.ok) setError(data.error ?? t.errorGeneric);
        else setSaves(data.saves ?? []);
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
  }, [t.errorGeneric]);

  async function removeSave(postId: string) {
    const res = await fetch(`/api/saves?post_id=${encodeURIComponent(postId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setSaves((prev) => prev.filter((s) => s.id !== postId));
    }
  }

  return (
    <div className="space-y-5 animate-pitaara-slide-in">
      <header className="flex items-center gap-3 pt-1">
        <Link
          href="/settings"
          aria-label={t.back}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink hover:border-line-strong"
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </Link>
        <div>
          <h1 className="font-title text-[24px] font-bold leading-tight tracking-[-0.02em] text-ink">
            {t.savedMoments}
          </h1>
          <p className="text-[13px] text-muted">Everything you kept</p>
        </div>
      </header>

      {error ? <Message tone="error">{error}</Message> : null}

      {loading ? (
        <p className="py-12 text-center text-sm text-muted">{t.loading}</p>
      ) : saves.length === 0 ? (
        <div className="pitaara-card px-6 py-10 text-center">
          <p className="text-sm text-muted">{t.noSavedYet}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {saves.map((post) => (
            <article key={post.id} className="pitaara-card space-y-3 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <AvatarCircle name={post.sender?.name ?? "Member"} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate font-title text-[15px] font-bold leading-tight text-ink">
                      {post.sender?.name ?? "Member"}
                    </p>
                    {post.circle ? (
                      <Link
                        href={`/chat/${post.circle.id}`}
                        className="text-xs font-medium text-plum hover:underline"
                      >
                        {post.circle.name || post.circle.type}
                      </Link>
                    ) : null}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void removeSave(post.id)}
                  className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-[10px] bg-marigold px-2.5 text-xs font-bold text-ink"
                >
                  <BookmarkIcon filled className="h-3 w-3" />
                  <span>{t.saved}</span>
                </button>
              </div>

              {post.photo_url ? (
                <div className="overflow-hidden rounded-[14px] border border-line bg-sand">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={post.photo_url}
                    alt={post.original_text || "Saved photo"}
                    className="max-h-60 w-full object-cover"
                  />
                </div>
              ) : null}

              {post.audio_url ? (
                <div className="rounded-[14px] bg-bg p-2.5">
                  <AudioPlayer src={post.audio_url} variant="waveform" />
                </div>
              ) : null}

              {post.original_text ? (
                <p className="text-[15px] leading-relaxed text-ink">{post.original_text}</p>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
