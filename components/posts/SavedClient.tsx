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
    <div className="space-y-5 animate-pitaara-fade-up">
      <header className="flex items-center gap-3 pt-1">
        <Link
          href="/settings"
          aria-label={t.back}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-white text-ink shadow-xs transition hover:border-plum/30 hover:text-plum active:scale-95"
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </Link>
        <div>
          <h1 className="font-title text-[1.7rem] font-extrabold leading-tight tracking-[-0.03em] text-ink">
            {t.savedMoments}
          </h1>
          <p className="text-xs font-medium text-muted">
            Keepsake moments you saved to revisit anytime
          </p>
        </div>
      </header>

      {error ? <Message tone="error">{error}</Message> : null}

      {loading ? (
        <p className="py-12 text-center text-sm font-semibold text-muted">{t.loading}</p>
      ) : saves.length === 0 ? (
        <div className="pitaara-card flex flex-col items-center gap-2.5 rounded-[28px] px-6 py-10 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-[#6B3B00]">
            <BookmarkIcon className="h-6 w-6" />
          </span>
          <p className="max-w-[260px] text-sm font-medium leading-relaxed text-muted">
            {t.noSavedYet}
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {saves.map((post) => (
            <article key={post.id} className="pitaara-card space-y-3.5 rounded-[28px] p-4">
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
                        className="text-xs font-semibold text-plum hover:underline"
                      >
                        {post.circle.name || post.circle.type}
                      </Link>
                    ) : null}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void removeSave(post.id)}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full bg-accent-soft px-3 py-1.5 text-xs font-bold text-[#6B3B00] transition hover:bg-marigold/50"
                >
                  <BookmarkIcon filled className="h-3 w-3" />
                  <span>{t.saved}</span>
                </button>
              </div>

              {post.photo_url ? (
                <div className="pitaara-polaroid rounded-2xl">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={post.photo_url}
                    alt={post.original_text || "Saved photo"}
                    className="max-h-60 w-full rounded-xl object-cover"
                  />
                </div>
              ) : null}

              {post.audio_url ? (
                <div className="rounded-2xl bg-surface-warm p-2.5">
                  <AudioPlayer src={post.audio_url} variant="waveform" />
                </div>
              ) : null}

              {post.original_text ? (
                <p className="text-[14.5px] font-medium leading-relaxed text-ink">
                  {post.original_text}
                </p>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
