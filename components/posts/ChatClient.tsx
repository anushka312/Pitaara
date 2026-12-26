"use client";

import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { Loading } from "@/components/Loading";
import { Message } from "@/components/Message";
import { PostCard, type PostItem } from "@/components/posts/PostCard";
import type { PostDelivery } from "@/lib/types";

export function ChatClient({ circleId }: { circleId: string }) {
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [delivery, setDelivery] = useState<PostDelivery>("now");
  const [replyTo, setReplyTo] = useState<PostItem | null>(null);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadPosts = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/posts?circle_id=${encodeURIComponent(circleId)}&order=asc`
      );
      const data = (await response.json()) as {
        posts?: PostItem[];
        error?: string;
      };
      if (!response.ok) {
        setError(data.error ?? "Could not load messages.");
        return;
      }
      setPosts(data.posts ?? []);
    } catch {
      setError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }, [circleId]);

  useEffect(() => {
    let active = true;
    fetch(`/api/posts?circle_id=${encodeURIComponent(circleId)}&order=asc`)
      .then(async (response) => {
        const data = (await response.json()) as {
          posts?: PostItem[];
          error?: string;
        };
        if (!active) return;
        if (!response.ok) {
          setError(data.error ?? "Could not load messages.");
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
  }, [circleId]);

  async function handleSaveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (!text.trim() && !photo) {
      setError("Write a short note or attach a photo first.");
      return;
    }

    setSaving(true);
    try {
      let response: Response;
      if (photo) {
        const formData = new FormData();
        formData.append("circle_id", circleId);
        formData.append("kind", "text");
        formData.append("delivery", delivery);
        if (text.trim()) formData.append("original_text", text.trim());
        if (replyTo?.id) formData.append("reply_to", replyTo.id);
        formData.append("photo", photo);
        response = await fetch("/api/posts", { method: "POST", body: formData });
      } else {
        response = await fetch("/api/posts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            circle_id: circleId,
            kind: "text",
            delivery,
            original_text: text,
            reply_to: replyTo?.id ?? null,
          }),
        });
      }

      const data = (await response.json()) as { error?: string; warning?: string | null };
      if (!response.ok) {
        setError(data.error ?? "Could not save draft.");
        return;
      }

      setText("");
      setPhoto(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setReplyTo(null);
      setNotice(
        data.warning
          ? data.warning
          : "Saved as draft — edit it if you like, then click Share."
      );
      await loadPosts();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {error ? <Message tone="error">{error}</Message> : null}
      {notice ? <Message tone="success">{notice}</Message> : null}

      {loading ? (
        <Loading label="Loading moments..." />
      ) : posts.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line-strong bg-surface/60 p-5 text-sm text-muted">
          No moments here yet. Write a note or attach a photo below to save your
          first draft!
        </p>
      ) : (
        <div className="space-y-3">
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              onReply={(target) => setReplyTo(target)}
              onUpdated={loadPosts}
            />
          ))}
        </div>
      )}

      <form
        onSubmit={handleSaveDraft}
        className="pitaara-card space-y-3 rounded-3xl p-4"
      >
        {replyTo ? (
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-surface-muted px-3 py-2 text-xs text-muted">
            <span className="truncate">
              Replying to:{" "}
              <strong className="text-ink">
                {replyTo.original_text?.slice(0, 60) || "Voice moment"}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              className="font-semibold text-primary"
            >
              Clear
            </button>
          </div>
        ) : null}

        <textarea
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Write a small moment..."
          className="w-full rounded-2xl border border-line-strong bg-surface px-4 py-3 text-sm text-ink placeholder:text-subtle"
        />

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <label className="cursor-pointer rounded-xl border border-line-strong bg-surface-muted px-3 py-1.5 font-semibold text-ink hover:bg-accent-soft">
            {photo ? `Photo: ${photo.name}` : "Add photo (max 5 MB)"}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="sr-only"
              onChange={(e) => {
                const selected = e.target.files?.[0] ?? null;
                setPhoto(selected);
              }}
            />
          </label>
          {photo ? (
            <button
              type="button"
              onClick={() => {
                setPhoto(null);
                if (fileInputRef.current) fileInputRef.current.value = "";
              }}
              className="font-semibold text-primary"
            >
              Remove photo
            </button>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-1.5">
            {(["now", "recap"] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setDelivery(option)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                  delivery === option
                    ? "bg-accent text-ink"
                    : "bg-surface-muted text-muted"
                }`}
              >
                {option === "now" ? "Send now" : "Weekly box"}
              </button>
            ))}
          </div>

          <BigButton
            type="submit"
            fullWidth={false}
            className="min-h-10 px-4 py-2 text-xs"
            disabled={saving}
          >
            {saving ? "Saving..." : "Save draft"}
          </BigButton>
        </div>
      </form>
    </div>
  );
}
