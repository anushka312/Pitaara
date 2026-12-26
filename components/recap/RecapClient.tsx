"use client";

import { useCallback, useEffect, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { Loading } from "@/components/Loading";
import { Message } from "@/components/Message";
import { PostCard, type PostItem } from "@/components/posts/PostCard";
import { formatRecapLabel } from "@/lib/circles";
import type { CircleType, RecapDay } from "@/lib/types";

interface CircleRecapSummary {
  id: string;
  name: string | null;
  type: CircleType;
  recap_day: RecapDay;
  recap_time: string;
  timezone: string;
  is_creator: boolean;
  waiting_count: number;
  next_release_at: string | null;
  last_opened_at: string | null;
}

interface RecapGroup {
  sender: {
    id: string;
    name: string;
    username: string;
  };
  posts: PostItem[];
}

interface RecapResponse {
  opened_at: string | null;
  circle_id: string | null;
  groups: RecapGroup[];
  circles: CircleRecapSummary[];
  error?: string;
}

function formatDateTime(iso: string, timezone?: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: timezone || undefined,
    }).format(new Date(iso));
  } catch {
    return new Date(iso).toLocaleString();
  }
}

export function RecapClient() {
  const [selectedCircleId, setSelectedCircleId] = useState<string>("");
  const [data, setData] = useState<RecapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadRecap = useCallback(async (circleId: string) => {
    try {
      const url = circleId
        ? `/api/recap?circle_id=${encodeURIComponent(circleId)}`
        : "/api/recap";
      const response = await fetch(url);
      const json = (await response.json()) as RecapResponse;
      if (!response.ok) {
        setError(json.error ?? "Could not load your weekly box.");
        return;
      }
      setData(json);
    } catch {
      setError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const url = selectedCircleId
      ? `/api/recap?circle_id=${encodeURIComponent(selectedCircleId)}`
      : "/api/recap";

    fetch(url)
      .then(async (response) => {
        const json = (await response.json()) as RecapResponse;
        if (!active) return;
        if (!response.ok) {
          setError(json.error ?? "Could not load your weekly box.");
          return;
        }
        setData(json);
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
  }, [selectedCircleId]);

  async function handleOpenNow(circleId: string) {
    setError(null);
    setNotice(null);
    setOpeningId(circleId);
    try {
      const response = await fetch("/api/recap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ circle_id: circleId, action: "open_now" }),
      });
      const json = (await response.json()) as {
        error?: string;
        message?: string;
      };
      if (!response.ok) {
        setError(json.error ?? "Could not open the weekly box.");
        return;
      }
      setNotice(json.message ?? "Box opened!");
      await loadRecap(selectedCircleId);
    } catch {
      setError("Could not reach the server.");
    } finally {
      setOpeningId(null);
    }
  }

  const circles = data?.circles ?? [];
  const groups = data?.groups ?? [];
  const waitingCircles = circles.filter((c) => c.waiting_count > 0);

  return (
    <div className="space-y-5">
      {error ? <Message tone="error">{error}</Message> : null}
      {notice ? <Message tone="success">{notice}</Message> : null}

      {circles.length > 1 ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setError(null);
              setSelectedCircleId("");
            }}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              selectedCircleId === ""
                ? "bg-primary text-on-primary"
                : "bg-surface text-muted border border-line"
            }`}
          >
            All circles
          </button>
          {circles.map((circle) => (
            <button
              key={circle.id}
              type="button"
              onClick={() => {
                setError(null);
                setSelectedCircleId(circle.id);
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                selectedCircleId === circle.id
                  ? "bg-primary text-on-primary"
                  : "bg-surface text-muted border border-line"
              }`}
            >
              {circle.type === "direct"
                ? "Direct chat"
                : circle.name || circle.type}
            </button>
          ))}
        </div>
      ) : null}

      {loading ? (
        <Loading label="Checking your weekly box..." />
      ) : (
        <>
          {waitingCircles.length > 0 ? (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
                Sealed &amp; waiting
              </h2>
              {waitingCircles.map((circle) => (
                <div
                  key={circle.id}
                  className="pitaara-card flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4"
                >
                  <div className="space-y-1">
                    <p className="font-semibold text-ink">
                      {circle.type === "direct"
                        ? "Direct chat"
                        : circle.name || circle.type}{" "}
                      · {circle.waiting_count} waiting
                    </p>
                    <p className="text-xs text-muted">
                      {circle.next_release_at
                        ? `Opens ${formatDateTime(circle.next_release_at, circle.timezone)}`
                        : formatRecapLabel(
                            circle.recap_day,
                            circle.recap_time,
                            circle.timezone
                          )}
                    </p>
                  </div>

                  {circle.is_creator ? (
                    <BigButton
                      fullWidth={false}
                      className="min-h-10 px-4 py-2 text-xs"
                      disabled={openingId === circle.id}
                      onClick={() => handleOpenNow(circle.id)}
                    >
                      {openingId === circle.id ? "Opening..." : "Open now"}
                    </BigButton>
                  ) : (
                    <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-ink">
                      Sealed
                    </span>
                  )}
                </div>
              ))}
            </section>
          ) : null}

          <section className="space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
                Latest opened box
              </h2>
              {data?.opened_at ? (
                <span className="text-xs text-subtle">
                  {formatDateTime(data.opened_at)}
                </span>
              ) : null}
            </div>

            {groups.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-line-strong bg-surface/60 p-5 text-sm text-muted">
                No opened weekly box yet. Save a moment with &ldquo;Weekly
                box&rdquo; in any chat and share it — circle creators can click
                &ldquo;Open now&rdquo; above for demos.
              </p>
            ) : (
              <div className="space-y-5">
                {groups.map((group) => (
                  <div key={group.sender.id} className="space-y-2.5">
                    <h3 className="font-serif text-xl font-semibold text-ink">
                      {group.sender.name}{" "}
                      <span className="font-sans text-xs font-medium text-muted">
                        @{group.sender.username}
                      </span>
                    </h3>
                    <div className="space-y-3">
                      {group.posts.map((post) => (
                        <PostCard
                          key={post.id}
                          post={post}
                          showCircleLink={selectedCircleId === ""}
                          onUpdated={() => loadRecap(selectedCircleId)}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
