"use client";

import Link from "next/link";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { BigButton } from "@/components/BigButton";
import {
  ChevronRightIcon,
  ClockIcon,
  MessageIcon,
  PhoneIcon,
  PlusIcon,
} from "@/components/Icons";
import { Message } from "@/components/Message";
import { AvatarCircle } from "@/components/PitaaraArt";
import { useI18n } from "@/components/I18nProvider";
import {
  formatRecapShort,
  languageLabel,
  relativeShortDate,
  sanitizeTelHref,
} from "@/lib/format";
import type { CircleType, RecapDay } from "@/lib/types";

interface CircleMemberSummary {
  user_id: string;
  username: string;
  name: string;
  phone?: string | null;
  language?: string;
  photo_url?: string | null;
  role: string;
  status: "invited" | "joined";
  joined_at: string | null;
}

interface CircleItem {
  id: string;
  name: string | null;
  type: CircleType;
  invite_code: string;
  invite_url?: string;
  created_by: string | null;
  recap_day: RecapDay;
  recap_time: string;
  timezone: string;
  my_role: string;
  my_status: "invited" | "joined";
  is_creator: boolean;
  members: CircleMemberSummary[];
}

export function PeopleClient({
  myUserId,
  initialTab = "friends",
}: {
  myUserId: string;
  initialTab?: "friends" | "groups";
}) {
  const { t, lang } = useI18n();
  const [tab, setTab] = useState<"friends" | "groups">(initialTab);
  const [circles, setCircles] = useState<CircleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [panel, setPanel] = useState<"none" | "friend" | "join">("none");
  const [friendUsername, setFriendUsername] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadCircles = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/circles");
      const data = (await res.json()) as { circles?: CircleItem[]; error?: string };
      if (!res.ok) {
        setError(data.error ?? t.errorGeneric);
        return;
      }
      setCircles(data.circles ?? []);
    } catch {
      setError(t.errorGeneric);
    } finally {
      setLoading(false);
    }
  }, [t.errorGeneric]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/circles")
      .then(async (res) => {
        const data = (await res.json()) as { circles?: CircleItem[]; error?: string };
        if (cancelled) return;
        if (!res.ok) setError(data.error ?? t.errorGeneric);
        else setCircles(data.circles ?? []);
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

  const pendingInvites = circles.filter((c) => c.my_status === "invited");
  const joinedDirect = circles.filter((c) => c.my_status === "joined" && c.type === "direct");
  const joinedGroups = circles.filter((c) => c.my_status === "joined" && c.type !== "direct");

  async function handleAddFriend(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/circles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "direct", username: friendUsername.trim().toLowerCase() }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? t.errorGeneric);
        return;
      }
      setFriendUsername("");
      setPanel("none");
      setSuccess("Chat ready!");
      await loadCircles();
    } catch {
      setError(t.errorGeneric);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleJoinCode(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);

    const raw = inviteCode.trim();
    const linkMatch = /\/join\/([A-Za-z0-9]+)/.exec(raw);
    const cleaned = (linkMatch?.[1] ?? raw).toUpperCase();

    try {
      const res = await fetch("/api/circles/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invite_code: cleaned }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? t.errorGeneric);
        return;
      }
      setInviteCode("");
      setPanel("none");
      setSuccess("Joined!");
      await loadCircles();
    } catch {
      setError(t.errorGeneric);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAcceptInvite(circleId: string) {
    setError(null);
    const res = await fetch("/api/circles/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ circle_id: circleId }),
    });
    if (res.ok) {
      setSuccess("Invite accepted!");
      await loadCircles();
    } else {
      const data = (await res.json()) as { error?: string };
      setError(data.error ?? t.errorGeneric);
    }
  }

  return (
    <div className="space-y-5 animate-pitaara-slide-in">
      <header className="pt-1">
        <h1 className="font-title text-[26px] font-bold leading-tight tracking-[-0.025em] text-ink">
          {t.peopleTitle}
        </h1>
      </header>

      {/* Flat segmented toggle */}
      <div className="grid grid-cols-2 gap-1 rounded-[16px] bg-surface-muted p-1">
        <button
          type="button"
          onClick={() => {
            setTab("friends");
            setPanel("none");
          }}
          className={`min-h-[42px] cursor-pointer rounded-[12px] text-sm font-bold transition-colors ${
            tab === "friends" ? "bg-surface text-ink" : "text-muted hover:text-ink"
          }`}
        >
          {t.friends}
          {joinedDirect.length > 0 ? (
            <span className="ml-1.5 text-xs text-muted">{joinedDirect.length}</span>
          ) : null}
        </button>
        <button
          type="button"
          onClick={() => {
            setTab("groups");
            setPanel("none");
          }}
          className={`min-h-[42px] cursor-pointer rounded-[12px] text-sm font-bold transition-colors ${
            tab === "groups" ? "bg-surface text-ink" : "text-muted hover:text-ink"
          }`}
        >
          {t.groups}
          {joinedGroups.length > 0 ? (
            <span className="ml-1.5 text-xs text-muted">{joinedGroups.length}</span>
          ) : null}
        </button>
      </div>

      {error ? <Message tone="error">{error}</Message> : null}
      {success ? <Message tone="success">{success}</Message> : null}

      {pendingInvites.length > 0 ? (
        <section className="space-y-2 rounded-[20px] border border-marigold bg-cream p-4">
          <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-ink">
            {t.pendingInvites}
          </h2>
          <div className="space-y-2">
            {pendingInvites.map((invite) => {
              const other =
                invite.type === "direct"
                  ? invite.members.find((m) => m.user_id !== myUserId)
                  : null;
              const title = invite.name || other?.name || invite.type;
              return (
                <div
                  key={invite.id}
                  className="flex items-center justify-between gap-3 rounded-[14px] border border-line bg-surface px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <AvatarCircle name={title} photoUrl={other?.photo_url} size="sm" />
                    <p className="truncate font-title text-[15px] font-bold text-ink">{title}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleAcceptInvite(invite.id)}
                    className="h-9 shrink-0 cursor-pointer rounded-[12px] bg-green px-3.5 text-xs font-bold text-white"
                  >
                    {t.accept}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {loading ? (
        <div className="pitaara-card divide-y divide-line overflow-hidden">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex animate-pulse items-center gap-3 px-4 py-3.5">
              <div className="h-11 w-11 rounded-full bg-surface-muted" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-28 rounded bg-surface-muted" />
                <div className="h-3 w-20 rounded bg-surface-muted" />
              </div>
            </div>
          ))}
        </div>
      ) : tab === "friends" ? (
        <div className="space-y-4">
          {joinedDirect.length === 0 ? (
            <div className="pitaara-card px-5 py-8 text-center">
              <p className="text-sm text-muted">{t.noFriendsYet}</p>
            </div>
          ) : (
            <div className="pitaara-card divide-y divide-line overflow-hidden">
              {joinedDirect.map((circle) => {
                const other =
                  circle.members.find((m) => m.user_id !== myUserId) ?? circle.members[0];
                const telHref = sanitizeTelHref(other?.phone);
                return (
                  <div
                    key={circle.id}
                    className="flex items-center justify-between gap-2.5 px-4 py-3.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <AvatarCircle name={other?.name || "Friend"} photoUrl={other?.photo_url} />
                      <div className="min-w-0">
                        <p className="truncate font-title text-[15px] font-bold leading-tight text-ink">
                          {other?.name || "Friend"}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-muted">
                          {languageLabel(other?.language, lang)}
                          {other?.joined_at ? ` · ${relativeShortDate(other.joined_at)}` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {telHref ? (
                        <a
                          href={telHref}
                          aria-label={`${t.call} ${other?.name || "Friend"}`}
                          className="flex h-10 w-10 items-center justify-center rounded-full bg-green-soft text-green hover:opacity-85"
                        >
                          <PhoneIcon className="h-4 w-4" />
                        </a>
                      ) : null}
                      <Link
                        href={`/chat/${circle.id}`}
                        className="inline-flex h-10 items-center gap-1.5 rounded-[12px] bg-plum px-3.5 text-xs font-bold text-white hover:bg-plum-hover"
                      >
                        <MessageIcon className="h-3.5 w-3.5" />
                        <span>{t.chat}</span>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {panel === "friend" ? (
            <form onSubmit={handleAddFriend} className="pitaara-card space-y-3 p-5">
              <label htmlFor="add-friend-user" className="block text-[13px] font-bold text-ink">
                {t.inviteByUsername}
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[15px] font-semibold text-subtle">
                  @
                </span>
                <input
                  id="add-friend-user"
                  type="text"
                  required
                  value={friendUsername}
                  onChange={(e) => setFriendUsername(e.target.value.toLowerCase())}
                  placeholder="dadi_ji"
                  className="pitaara-input h-12 w-full pr-4 pl-8 text-[15px]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <BigButton variant="secondary" onClick={() => setPanel("none")}>
                  {t.cancel}
                </BigButton>
                <BigButton type="submit" disabled={submitting}>
                  {submitting ? t.saving : t.chat}
                </BigButton>
              </div>
            </form>
          ) : (
            <BigButton variant="primary" onClick={() => setPanel("friend")}>
              <PlusIcon className="h-4 w-4" />
              <span>{t.addFriend.replace(/^\+\s*/, "")}</span>
            </BigButton>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {joinedGroups.length === 0 ? (
            <div className="pitaara-card px-5 py-8 text-center">
              <p className="text-sm text-muted">{t.noGroupsYet}</p>
            </div>
          ) : (
            <div className="pitaara-card divide-y divide-line overflow-hidden">
              {joinedGroups.map((group) => (
                <Link
                  key={group.id}
                  href={`/chat/${group.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-bg"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <AvatarCircle name={group.name || group.type} />
                    <div className="min-w-0">
                      <p className="truncate font-title text-[15px] font-bold leading-tight text-ink">
                        {group.name || group.type}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted">
                        <span>
                          {group.members.length}{" "}
                          {group.members.length === 1 ? "person" : "people"}
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <ClockIcon className="h-3 w-3" />
                          {formatRecapShort(group.recap_day, group.recap_time)}
                        </span>
                      </p>
                    </div>
                  </div>
                  <ChevronRightIcon className="h-4 w-4 shrink-0 text-subtle" />
                </Link>
              ))}
            </div>
          )}

          {panel === "join" ? (
            <form onSubmit={handleJoinCode} className="pitaara-card space-y-3 p-5">
              <label htmlFor="join-code-input" className="block text-[13px] font-bold text-ink">
                {t.joinInvite}
              </label>
              <input
                id="join-code-input"
                type="text"
                required
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder="ABCD2345 or invite URL"
                className="pitaara-input h-12 w-full px-4 text-[15px]"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <BigButton variant="secondary" onClick={() => setPanel("none")}>
                  {t.cancel}
                </BigButton>
                <BigButton type="submit" disabled={submitting}>
                  {submitting ? t.loading : t.open}
                </BigButton>
              </div>
            </form>
          ) : (
            <div className="space-y-2.5">
              <Link href="/people/create-group" className="block">
                <BigButton variant="primary">
                  <PlusIcon className="h-4 w-4" />
                  <span>{t.createGroup.replace(/^\+\s*/, "")}</span>
                </BigButton>
              </Link>
              <BigButton variant="secondary" onClick={() => setPanel("join")}>
                {t.joinInvite}
              </BigButton>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
