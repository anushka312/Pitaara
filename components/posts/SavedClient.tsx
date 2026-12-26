"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Loading } from "@/components/Loading";
import { Message } from "@/components/Message";
import { PostCard, type PostItem } from "@/components/posts/PostCard";

export function SavedClient() {
  const [saves, setSaves] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSaves = useCallback(async () => {
    try {
      const response = await fetch("/api/saves");
      const data = (await response.json()) as {
        saves?: PostItem[];
        error?: string;
      };
      if (!response.ok) {
        setError(data.error ?? "Could not load your saved moments.");
        return;
      }
      setSaves(data.saves ?? []);
    } catch {
      setError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/saves")
      .then(async (response) => {
        const data = (await response.json()) as {
          saves?: PostItem[];
          error?: string;
        };
        if (!active) return;
        if (!response.ok) {
          setError(data.error ?? "Could not load your saved moments.");
          return;
        }
        setSaves(data.saves ?? []);
      })
      .catch(() => {
        if (active) setError("Could not reach the server.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-4">
      {error ? <Message tone="error">{error}</Message> : null}

      {loading ? (
        <Loading label="Loading saved moments..." />
      ) : saves.length === 0 ? (
        <div className="space-y-3 rounded-2xl border border-dashed border-line-strong bg-surface/60 p-5 text-sm text-muted">
          <p>
            You haven&apos;t saved any moments yet. Tap <strong>Save</strong> on
            any moment to keep it here.
          </p>
          <Link
            href="/home"
            className="inline-block font-semibold text-primary hover:underline"
          >
            Browse Home
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {saves.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              showCircleLink
              onUpdated={loadSaves}
            />
          ))}
        </div>
      )}
    </div>
  );
}
