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
  SparkleIcon,
  UsersIcon,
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
        body: JSON.stringify({
          type: "direct",
          username: friendUsername.trim().toLowerCase(),
        }),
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
    <div className="space-y-5 animate-pitaara-fade-up">
      <header className="space-y-1 pt-1">
        <h1 className="font-title text-[2rem] font-extrabold leading-tight tracking-[-0.03em] text-ink">
          {t.peopleTitle}
        </h1>
        <p className="text-[13.5px] font-medium text-muted">
          Your close circle for voice notes, calls &amp; weekly Pitaaras
        </p>
      </header>

      {/* Smooth Sliding Segmented Toggle */}
      <div className="relative grid grid-cols-2 rounded-2xl bg-surface-muted p-1 shadow-[inset_0_1px_2px_rgba(34,20,26,0.06)]">
        <span
          aria-hidden="true"
          className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-[14px] bg-white shadow-[0_2px_10px_rgba(34,20,26,0.1)] transition-transform duration-250 ease-out ${
            tab === "groups" ? "translate-x-full" : "translate-x-0"
          }`}
        />
        <button
          type="button"
          onClick={() => {
            setTab("friends");
            setPanel("none");
          }}
          className={`relative z-10 min-h-[44px] cursor-pointer rounded-[14px] text-sm font-bold transition-colors ${
            tab === "friends" ? "text-plum" : "text-muted hover:text-ink"
          }`}
        >
          {t.friends}{" "}
          {joinedDirect.length > 0 ? (
            <span className="ml-1 rounded-full bg-plum/10 px-1.5 py-0.5 text-[11px] font-extrabold text-plum">
              {joinedDirect.length}
            </span>
          ) : null}
        </button>
        <button
          type="button"
          onClick={() => {
            setTab("groups");
            setPanel("none");
          }}
          className={`relative z-10 min-h-[44px] cursor-pointer rounded-[14px] text-sm font-bold transition-colors ${
            tab === "groups" ? "text-plum" : "text-muted hover:text-ink"
          }`}
        >
          {t.groups}{" "}
          {joinedGroups.length > 0 ? (
            <span className="ml-1 rounded-full bg-plum/10 px-1.5 py-0.5 text-[11px] font-extrabold text-plum">
              {joinedGroups.length}
            </span>
          ) : null}
        </button>
      </div>

      {error ? <Message tone="error">{error}</Message> : null}
      {success ? <Message tone="success">{success}</Message> : null}

      {/* Pending invites banner */}
      {pendingInvites.length > 0 ? (
        <section className="space-y-2.5 rounded-[26px] border border-marigold/45 bg-accent-soft/75 p-4">
          <h2 className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.1em] text-[#6B3B00]">
            <SparkleIcon className="h-3.5 w-3.5 text-plum" />
            <span>{t.pendingInvites}</span>
          </h2>
          {pendingInvites.map((invite) => {
            const other =
              invite.type === "direct"
                ? invite.members.find((m) => m.user_id !== myUserId)
                : null;
            const title = invite.name || other?.name || invite.type;
            return (
              <div
                key={invite.id}
                className="flex items-center justify-between gap-3 rounded-2xl bg-white px-3.5 py-3 shadow-xs"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <AvatarCircle name={title} photoUrl={other?.photo_url} size="sm" />
                  <p className="truncate font-title text-[15px] font-bold text-ink">
                    {title}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleAcceptInvite(invite.id)}
                  className="shrink-0 cursor-pointer rounded-xl bg-green px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-green-hover active:scale-95"
                >
                  {t.accept}
                </button>
              </div>
            );
          })}
        </section>
      ) : null}

      {loading ? (
        <div className="space-y-2.5">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="pitaara-card flex animate-pulse items-center gap-3 rounded-[24px] p-4"
            >
              <div className="h-11 w-11 rounded-full bg-surface-muted" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-28 rounded-full bg-surface-muted" />
                <div className="h-3 w-20 rounded-full bg-surface-muted/80" />
              </div>
            </div>
          ))}
        </div>
      ) : tab === "friends" ? (
        <div className="space-y-3">
          {joinedDirect.length === 0 ? (
            <div className="pitaara-card flex flex-col items-center gap-2 rounded-[26px] px-5 py-8 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-plum">
                <UsersIcon className="h-6 w-6" />
              </span>
              <p className="max-w-[260px] text-sm font-medium text-muted">
                {t.noFriendsYet}
              </p>
            </div>
          ) : (
            joinedDirect.map((circle) => {
              const other =
                circle.members.find((m) => m.user_id !== myUserId) ?? circle.members[0];
              const telHref = sanitizeTelHref(other?.phone);
              return (
                <div
                  key={circle.id}
                  className="pitaara-card-interactive flex items-center justify-between gap-2.5 rounded-[24px] px-4 py-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <AvatarCircle
                      name={other?.name || "Friend"}
                      photoUrl={other?.photo_url}
                    />
                    <div className="min-w-0">
                      <p className="truncate font-title text-[16px] font-bold leading-tight text-ink">
                        {other?.name || "Friend"}
                      </p>
                      <p className="mt-0.5 truncate text-xs font-medium text-muted">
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
                        className="flex h-10 w-10 items-center justify-center rounded-xl border border-line-strong bg-white text-plum shadow-xs transition hover:border-plum/40 hover:bg-primary-soft active:scale-95"
                      >
                        <PhoneIcon className="h-4 w-4" />
                      </a>
                    ) : null}
                    <Link
                      href={`/chat/${circle.id}`}
                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-plum px-3.5 text-xs font-bold text-white shadow-xs transition hover:bg-plum-hover active:scale-95"
                    >
                      <MessageIcon className="h-3.5 w-3.5" />
                      <span>{t.chat}</span>
                    </Link>
                  </div>
                </div>
              );
            })
          )}

          {panel === "friend" ? (
            <form
              onSubmit={handleAddFriend}
              className="pitaara-card animate-pitaara-fade-up space-y-3 rounded-[26px] p-5"
            >
              <label htmlFor="add-friend-user" className="block text-[13px] font-bold text-ink">
                {t.inviteByUsername}
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[15px] font-bold text-subtle">
                  @
                </span>
                <input
                  id="add-friend-user"
                  type="text"
                  required
                  value={friendUsername}
                  onChange={(e) => setFriendUsername(e.target.value.toLowerCase())}
                  placeholder="dadi_ji"
                  className="pitaara-input h-12 w-full rounded-2xl pr-4 pl-8 text-[15px]"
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
            <button
              type="button"
              onClick={() => setPanel("friend")}
              className="flex min-h-[54px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed border-plum/45 bg-primary-soft/35 text-[14.5px] font-bold text-plum transition hover:border-plum hover:bg-primary-soft/75 active:scale-[0.985]"
            >
              <PlusIcon className="h-4 w-4 stroke-[2.5]" />
              <span>{t.addFriend.replace(/^\+\s*/, "")}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {joinedGroups.length === 0 ? (
            <div className="pitaara-card flex flex-col items-center gap-2 rounded-[26px] px-5 py-8 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sage/60 text-green">
                <UsersIcon className="h-6 w-6" />
              </span>
              <p className="max-w-[260px] text-sm font-medium text-muted">
                {t.noGroupsYet}
              </p>
            </div>
          ) : (
            joinedGroups.map((group) => (
              <Link
                key={group.id}
                href={`/chat/${group.id}`}
                className="pitaara-card-interactive flex items-center justify-between gap-3 rounded-[24px] px-4 py-3.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <AvatarCircle name={group.name || group.type} />
                  <div className="min-w-0">
                    <p className="truncate font-title text-[16px] font-bold leading-tight text-ink">
                      {group.name || group.type}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs font-medium text-muted">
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
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-plum">
                  <ChevronRightIcon className="h-4 w-4 stroke-[2.2]" />
                </span>
              </Link>
            ))
          )}

          {panel === "join" ? (
            <form
              onSubmit={handleJoinCode}
              className="pitaara-card animate-pitaara-fade-up space-y-3 rounded-[26px] p-5"
            >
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
                className="pitaara-input h-12 w-full rounded-2xl px-4 text-[15px]"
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
            <div className="space-y-2.5 pt-1">
              <Link
                href="/people/create-group"
                className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#AE2261] to-[#8C184C] px-5 text-[15px] font-bold text-white shadow-[0_10px_24px_-10px_rgba(155,29,86,0.6),inset_0_1px_0_rgba(255,255,255,0.22)] transition hover:brightness-105 active:scale-[0.98]"
              >
                <PlusIcon className="h-4 w-4 stroke-[2.5]" />
                <span>{t.createGroup.replace(/^\+\s*/, "")}</span>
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
