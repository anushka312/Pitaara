"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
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
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Link
          href="/settings"
          aria-label={t.back}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-xl font-bold text-ink shadow-sm"
        >
          ‹
        </Link>
        <h1 className="font-title text-3xl font-extrabold text-green">
          {t.savedMoments}
        </h1>
      </div>

      {error ? <Message tone="error">{error}</Message> : null}

      {loading ? (
        <p className="py-12 text-center text-sm font-bold text-muted">{t.loading}</p>
      ) : saves.length === 0 ? (
        <div className="pitaara-card rounded-3xl p-6 text-center text-sm text-muted">
          {t.noSavedYet}
        </div>
      ) : (
        <div className="space-y-3">
          {saves.map((post) => (
            <article key={post.id} className="pitaara-card space-y-3 rounded-3xl p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <AvatarCircle name={post.sender?.name ?? "Member"} size="sm" />
                  <div>
                    <p className="font-heading text-xl leading-tight text-green">
                      {post.sender?.name ?? "Member"}
                    </p>
                    {post.circle ? (
                      <Link
                        href={`/chat/${post.circle.id}`}
                        className="text-xs font-semibold text-muted underline"
                      >
                        {post.circle.name || post.circle.type}
                      </Link>
                    ) : null}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void removeSave(post.id)}
                  className="rounded-full bg-marigold/35 px-3 py-1 text-xs font-bold text-ink"
                >
                  {t.saved}
                </button>
              </div>

              {post.photo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={post.photo_url}
                  alt={post.original_text || "Saved photo"}
                  className="max-h-60 w-full rounded-2xl object-cover"
                />
              ) : null}

              {post.audio_url ? (
                <AudioPlayer src={post.audio_url} variant="waveform" />
              ) : null}

              {post.original_text ? (
                <p className="text-sm font-medium leading-relaxed text-ink">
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
