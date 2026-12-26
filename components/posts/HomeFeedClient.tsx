"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Loading } from "@/components/Loading";
import { Message } from "@/components/Message";
import { PostCard, type PostItem } from "@/components/posts/PostCard";

export function HomeFeedClient() {
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPosts = useCallback(async () => {
    try {
      const response = await fetch("/api/posts?order=desc");
      const data = (await response.json()) as {
        posts?: PostItem[];
        error?: string;
      };
      if (!response.ok) {
        setError(data.error ?? "Could not load moments.");
        return;
      }
      setPosts(data.posts ?? []);
    } catch {
      setError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/posts?order=desc")
      .then(async (response) => {
        const data = (await response.json()) as {
          posts?: PostItem[];
          error?: string;
        };
        if (!active) return;
        if (!response.ok) {
          setError(data.error ?? "Could not load moments.");
          return;
        }
        setPosts(data.posts ?? []);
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
        <Loading label="Loading moments..." />
      ) : posts.length === 0 ? (
        <div className="space-y-3 rounded-2xl border border-dashed border-line-strong bg-surface/60 p-5 text-sm text-muted">
          <p>No moments yet. Open People to start a chat or circle.</p>
          <Link
            href="/people"
            className="inline-block font-semibold text-primary hover:underline"
          >
            Go to People
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              showCircleLink
              onUpdated={loadPosts}
            />
          ))}
        </div>
      )}
    </div>
  );
}
