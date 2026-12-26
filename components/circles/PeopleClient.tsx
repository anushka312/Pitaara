"use client";

import Link from "next/link";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { Loading } from "@/components/Loading";
import { Message } from "@/components/Message";
import {
  DEFAULT_RECAP_DAY,
  DEFAULT_TIMEZONE,
  RECAP_DAYS,
  formatRecapLabel,
} from "@/lib/circles";
import type { CircleType, RecapDay } from "@/lib/types";

interface CircleMemberItem {
  user_id: string;
  username: string;
  name: string;
  photo_path: string | null;
  role: string;
  status: "invited" | "joined";
}

interface CircleItem {
  id: string;
  name: string | null;
  type: CircleType;
  invite_code: string;
  created_by: string | null;
  recap_day: RecapDay;
  recap_time: string;
  timezone: string;
  my_status: "invited" | "joined";
  is_creator: boolean;
  members: CircleMemberItem[];
}

function getDisplayName(circle: CircleItem, currentUserId: string): string {
  if (circle.type !== "direct") {
    return circle.name || "Untitled circle";
  }
  const other = circle.members.find((m) => m.user_id !== currentUserId);
  return other ? other.name : "Direct chat";
}

export function PeopleClient({ currentUserId }: { currentUserId: string }) {
  const [circles, setCircles] = useState<CircleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create form state
  const [type, setType] = useState<CircleType>("direct");
  const [circleName, setCircleName] = useState("");
  const [friendUsername, setFriendUsername] = useState("");
  const [recapDay, setRecapDay] = useState<RecapDay>(DEFAULT_RECAP_DAY);
  const [recapTime, setRecapTime] = useState("18:00");
  const [timezone, setTimezone] = useState(DEFAULT_TIMEZONE);
  const [creating, setCreating] = useState(false);

  // Join by code state
  const [joinCode, setJoinCode] = useState("");
  const [joining, setJoining] = useState(false);

  // Inline schedule edit & invite state
  const [editingCircleId, setEditingCircleId] = useState<string | null>(null);
  const [editDay, setEditDay] = useState<RecapDay>(DEFAULT_RECAP_DAY);
  const [editTime, setEditTime] = useState("18:00");
  const [editTimezone, setEditTimezone] = useState(DEFAULT_TIMEZONE);
  const [inviteInputs, setInviteInputs] = useState<Record<string, string>>({});
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const loadCircles = useCallback(async () => {
    try {
      const response = await fetch("/api/circles");
      const data = (await response.json()) as {
        circles?: CircleItem[];
        error?: string;
      };
      if (!response.ok) {
        setError(data.error ?? "Could not load your circles.");
        return;
      }
      setCircles(data.circles ?? []);
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/circles")
      .then(async (response) => {
        const data = (await response.json()) as {
          circles?: CircleItem[];
          error?: string;
        };
        if (!active) return;
        if (!response.ok) {
          setError(data.error ?? "Could not load your circles.");
          return;
        }
        setCircles(data.circles ?? []);
      })
      .catch(() => {
        if (active) {
          setError("Could not reach the server. Please try again.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setCreating(true);

    try {
      const payload =
        type === "direct"
          ? {
              type,
              username: friendUsername.trim().toLowerCase(),
              recap_day: recapDay,
              recap_time: recapTime,
              timezone,
            }
          : {
              type,
              name: circleName.trim(),
              usernames: friendUsername
                .split(",")
                .map((u) => u.trim().toLowerCase())
                .filter(Boolean),
              recap_day: recapDay,
              recap_time: recapTime,
              timezone,
            };

      const response = await fetch("/api/circles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await response.json()) as {
        error?: string;
        existing?: boolean;
        missing_usernames?: string[];
      };

      if (!response.ok) {
        setError(data.error ?? "Could not create circle.");
        return;
      }

      if (data.existing) {
        setNotice("You already have a direct chat with this person.");
      } else if (data.missing_usernames && data.missing_usernames.length > 0) {
        setNotice(
          `Circle created! Could not find: ${data.missing_usernames.join(", ")} — share the invite link with them instead.`
        );
      } else {
        setNotice("Circle created.");
      }

      setCircleName("");
      setFriendUsername("");
      await loadCircles();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setCreating(false);
    }
  }

  async function handleJoinByCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setJoining(true);

    try {
      const response = await fetch("/api/circles/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invite_code: joinCode.trim() }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Could not join circle.");
        return;
      }
      setJoinCode("");
      setNotice("You joined the circle!");
      await loadCircles();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setJoining(false);
    }
  }

  async function handleAcceptInvite(circleId: string) {
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/circles/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ circle_id: circleId }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Could not accept invite.");
        return;
      }
      setNotice("Invite accepted!");
      await loadCircles();
    } catch {
      setError("Could not reach the server. Please try again.");
    }
  }

  async function handleInviteToCircle(circleId: string) {
    const username = (inviteInputs[circleId] ?? "").trim().toLowerCase();
    if (!username) return;
    setError(null);
    setNotice(null);

    try {
      const response = await fetch("/api/circles/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ circle_id: circleId, username }),
      });
      const data = (await response.json()) as { error?: string; already_member?: boolean };
      if (!response.ok) {
        setError(data.error ?? "Could not send invite.");
        return;
      }
      setInviteInputs((prev) => ({ ...prev, [circleId]: "" }));
      setNotice(
        data.already_member
          ? `@${username} is already in this circle.`
          : `Invited @${username}!`
      );
      await loadCircles();
    } catch {
      setError("Could not reach the server. Please try again.");
    }
  }

  async function handleSaveSchedule(circleId: string) {
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/circles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          circle_id: circleId,
          recap_day: editDay,
          recap_time: editTime,
          timezone: editTimezone,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Could not update recap schedule.");
        return;
      }
      setEditingCircleId(null);
      setNotice("Recap schedule updated.");
      await loadCircles();
    } catch {
      setError("Could not reach the server. Please try again.");
    }
  }

  async function handleCopyInvite(code: string) {
    try {
      const url = `${window.location.origin}/join/${code}`;
      await navigator.clipboard.writeText(url);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      setNotice(`Invite link: /join/${code}`);
    }
  }

  const pendingInvites = circles.filter((c) => c.my_status === "invited");
  const joinedCircles = circles.filter((c) => c.my_status === "joined");

  return (
    <div className="space-y-6">
      {error ? <Message tone="error">{error}</Message> : null}
      {notice ? <Message tone="success">{notice}</Message> : null}

      {pendingInvites.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
            Pending invites
          </h2>
          {pendingInvites.map((circle) => (
            <div
              key={circle.id}
              className="pitaara-card flex items-center justify-between gap-3 rounded-2xl p-4"
            >
              <div>
                <p className="font-semibold text-ink">
                  {getDisplayName(circle, currentUserId)}
                </p>
                <p className="text-xs capitalize text-muted">{circle.type}</p>
              </div>
              <BigButton
                fullWidth={false}
                className="min-h-10 px-4 py-2 text-sm"
                onClick={() => handleAcceptInvite(circle.id)}
              >
                Accept
              </BigButton>
            </div>
          ))}
        </section>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
          Your circles & chats
        </h2>

        {loading ? (
          <Loading label="Loading circles..." />
        ) : joinedCircles.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line-strong bg-surface/60 p-5 text-sm text-muted">
            No circles yet. Start a direct chat with one friend or create a
            family/friends circle below.
          </p>
        ) : (
          <div className="space-y-3">
            {joinedCircles.map((circle) => {
              const isEditing = editingCircleId === circle.id;
              return (
                <article
                  key={circle.id}
                  className="pitaara-card space-y-3 rounded-3xl p-5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        href={`/chat/${circle.id}`}
                        className="font-serif text-xl font-semibold text-ink hover:text-primary"
                      >
                        {getDisplayName(circle, currentUserId)}
                      </Link>
                      <p className="mt-0.5 text-xs text-muted">
                        {formatRecapLabel(
                          circle.recap_day,
                          circle.recap_time,
                          circle.timezone
                        )}
                      </p>
                    </div>
                    <span className="rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold capitalize text-ink">
                      {circle.type}
                    </span>
                  </div>

                  <p className="text-xs text-muted">
                    Members:{" "}
                    {circle.members
                      .map((m) =>
                        m.status === "invited"
                          ? `@${m.username} (invited)`
                          : `@${m.username}`
                      )
                      .join(", ")}
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/chat/${circle.id}`}
                      className="rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-on-primary hover:bg-primary-hover"
                    >
                      Open chat
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleCopyInvite(circle.invite_code)}
                      className="rounded-xl border border-line-strong bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-surface-muted"
                    >
                      {copiedCode === circle.invite_code
                        ? "Link copied!"
                        : `Copy invite (${circle.invite_code})`}
                    </button>
                    {circle.is_creator ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (isEditing) {
                            setEditingCircleId(null);
                          } else {
                            setEditingCircleId(circle.id);
                            setEditDay(circle.recap_day);
                            setEditTime(circle.recap_time.slice(0, 5));
                            setEditTimezone(circle.timezone);
                          }
                        }}
                        className="rounded-xl px-3 py-2 text-xs font-semibold text-primary hover:bg-primary-soft"
                      >
                        {isEditing ? "Cancel" : "Edit recap"}
                      </button>
                    ) : null}
                  </div>

                  {isEditing ? (
                    <div className="space-y-3 rounded-2xl bg-surface-muted p-3.5">
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          aria-label="Recap day"
                          value={editDay}
                          onChange={(e) => setEditDay(e.target.value as RecapDay)}
                          className="rounded-xl border border-line-strong bg-surface px-3 py-2 text-sm text-ink capitalize"
                        >
                          {RECAP_DAYS.map((day) => (
                            <option key={day} value={day}>
                              {day}
                            </option>
                          ))}
                        </select>
                        <input
                          type="time"
                          aria-label="Recap time"
                          value={editTime}
                          onChange={(e) => setEditTime(e.target.value)}
                          className="rounded-xl border border-line-strong bg-surface px-3 py-2 text-sm text-ink"
                        />
                      </div>
                      <input
                        type="text"
                        aria-label="Timezone"
                        value={editTimezone}
                        onChange={(e) => setEditTimezone(e.target.value)}
                        className="w-full rounded-xl border border-line-strong bg-surface px-3 py-2 text-sm text-ink"
                      />
                      <BigButton
                        fullWidth={false}
                        className="min-h-10 px-4 py-2 text-sm"
                        onClick={() => handleSaveSchedule(circle.id)}
                      >
                        Save schedule
                      </BigButton>
                    </div>
                  ) : null}

                  {circle.type !== "direct" ? (
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        placeholder="Invite by username"
                        value={inviteInputs[circle.id] ?? ""}
                        onChange={(e) =>
                          setInviteInputs((prev) => ({
                            ...prev,
                            [circle.id]: e.target.value.toLowerCase(),
                          }))
                        }
                        className="flex-1 rounded-xl border border-line-strong bg-surface px-3 py-2 text-xs text-ink placeholder:text-subtle"
                      />
                      <button
                        type="button"
                        onClick={() => handleInviteToCircle(circle.id)}
                        className="rounded-xl border border-line-strong bg-surface-muted px-3 py-2 text-xs font-semibold text-ink hover:bg-accent-soft"
                      >
                        Invite
                      </button>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="pitaara-card space-y-4 rounded-3xl p-5">
        <h2 className="font-serif text-xl font-semibold text-ink">
          New circle or direct chat
        </h2>

        <div className="grid grid-cols-3 rounded-2xl bg-surface-muted p-1">
          {(["direct", "family", "friends"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setType(option)}
              className={`rounded-xl py-2 text-xs font-semibold capitalize transition-colors ${
                type === option
                  ? "bg-surface text-ink shadow-xs"
                  : "text-muted hover:text-ink"
              }`}
            >
              {option}
            </button>
          ))}
        </div>

        <form onSubmit={handleCreate} className="space-y-3">
          {type !== "direct" ? (
            <input
              type="text"
              required
              maxLength={60}
              placeholder={type === "family" ? "e.g. Home Family" : "e.g. College Crew"}
              value={circleName}
              onChange={(e) => setCircleName(e.target.value)}
              className="w-full rounded-2xl border border-line-strong bg-surface px-4 py-3 text-sm text-ink placeholder:text-subtle"
            />
          ) : null}

          <input
            type="text"
            required={type === "direct"}
            placeholder={
              type === "direct"
                ? "Friend's username"
                : "Invite usernames (comma-separated, optional)"
            }
            value={friendUsername}
            onChange={(e) => setFriendUsername(e.target.value)}
            className="w-full rounded-2xl border border-line-strong bg-surface px-4 py-3 text-sm text-ink placeholder:text-subtle"
          />

          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Weekly recap day"
              value={recapDay}
              onChange={(e) => setRecapDay(e.target.value as RecapDay)}
              className="rounded-2xl border border-line-strong bg-surface px-3 py-2.5 text-sm text-ink capitalize"
            >
              {RECAP_DAYS.map((day) => (
                <option key={day} value={day}>
                  {day}
                </option>
              ))}
            </select>
            <input
              type="time"
              aria-label="Weekly recap time"
              value={recapTime}
              onChange={(e) => setRecapTime(e.target.value)}
              className="rounded-2xl border border-line-strong bg-surface px-3 py-2.5 text-sm text-ink"
            />
          </div>

          <input
            type="text"
            aria-label="Timezone"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            placeholder="Asia/Kolkata"
            className="w-full rounded-2xl border border-line-strong bg-surface px-4 py-2.5 text-sm text-ink placeholder:text-subtle"
          />

          <BigButton type="submit" disabled={creating}>
            {creating
              ? "Creating..."
              : type === "direct"
                ? "Start direct chat"
                : `Create ${type} circle`}
          </BigButton>
        </form>
      </section>

      <section className="pitaara-card space-y-3 rounded-3xl p-5">
        <h2 className="font-serif text-xl font-semibold text-ink">
          Join with invite code
        </h2>
        <form onSubmit={handleJoinByCode} className="flex gap-2">
          <input
            type="text"
            required
            placeholder="e.g. A7K2M9PX"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            className="flex-1 rounded-2xl border border-line-strong bg-surface px-4 py-3 text-sm uppercase text-ink placeholder:text-subtle"
          />
          <BigButton
            type="submit"
            fullWidth={false}
            className="min-h-11 px-5 py-2.5 text-sm"
            disabled={joining}
          >
            {joining ? "Joining..." : "Join"}
          </BigButton>
        </form>
      </section>
    </div>
  );
}
