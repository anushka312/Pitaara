"use client";

import Link from "next/link";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { BigButton } from "@/components/BigButton";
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

const DAYS: RecapDay[] = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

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

  // Panels (opened from + Add friend, + Create group, Join with invite link)
  const [panel, setPanel] = useState<"none" | "friend" | "group" | "join">("none");

  // Form states
  const [friendUsername, setFriendUsername] = useState("");
  const [groupName, setGroupName] = useState("");
  const [groupType, setGroupType] = useState<"family" | "friends">("family");
  const [groupDay, setGroupDay] = useState<RecapDay>("sunday");
  const [groupTime, setGroupTime] = useState("18:00");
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

  async function handleCreateGroup(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/circles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: groupType,
          name: groupName.trim(),
          recap_day: groupDay,
          recap_time: groupTime,
          timezone: "Asia/Kolkata",
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? t.errorGeneric);
        return;
      }
      setGroupName("");
      setPanel("none");
      setSuccess("Group created!");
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

    // Support pasting either a raw code OR a full /join/CODE link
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
    <div className="space-y-5">
      <h1 className="font-title text-4xl font-extrabold tracking-tight text-green">
        {t.peopleTitle}
      </h1>

      {/* Friends | Groups pill toggle matching div-11.png (coral) & div-7.png (plum) */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => {
            setTab("friends");
            setPanel("none");
          }}
          className={`min-h-[48px] rounded-full text-base font-bold transition ${
            tab === "friends"
              ? "bg-[#DF3B3E] text-white shadow-sm"
              : "border-2 border-[#DF3B3E] bg-white text-[#DF3B3E]"
          }`}
        >
          {t.friends}
        </button>
        <button
          type="button"
          onClick={() => {
            setTab("groups");
            setPanel("none");
          }}
          className={`min-h-[48px] rounded-full text-base font-bold transition ${
            tab === "groups"
              ? "bg-plum text-white shadow-sm"
              : "border-2 border-plum bg-white text-plum"
          }`}
        >
          {t.groups}
        </button>
      </div>

      {error ? <Message tone="error">{error}</Message> : null}
      {success ? <Message tone="success">{success}</Message> : null}

      {/* Pending invites */}
      {pendingInvites.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-sm font-bold text-plum">{t.pendingInvites}</h2>
          {pendingInvites.map((invite) => {
            const other =
              invite.type === "direct"
                ? invite.members.find((m) => m.user_id !== myUserId)
                : null;
            const title = invite.name || other?.name || invite.type;
            return (
              <div
                key={invite.id}
                className="pitaara-card flex items-center justify-between gap-3 rounded-3xl px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <AvatarCircle name={title} photoUrl={other?.photo_url} />
                  <p className="font-heading text-xl text-green">{title}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleAcceptInvite(invite.id)}
                  className="rounded-full bg-green px-4 py-2 text-sm font-bold text-white"
                >
                  {t.accept}
                </button>
              </div>
            );
          })}
        </section>
      ) : null}

      {loading ? (
        <p className="py-10 text-center text-sm font-bold text-muted">{t.loading}</p>
      ) : tab === "friends" ? (
        /* FRIENDS TAB (div-11.png) */
        <div className="space-y-3">
          {joinedDirect.length === 0 ? (
            <div className="pitaara-card rounded-3xl p-5 text-center text-sm text-muted">
              {t.noFriendsYet}
            </div>
          ) : (
            joinedDirect.map((circle) => {
              const other =
                circle.members.find((m) => m.user_id !== myUserId) ?? circle.members[0];
              const telHref = sanitizeTelHref(other?.phone);
              return (
                <div
                  key={circle.id}
                  className="pitaara-card flex items-center justify-between gap-2 rounded-3xl px-4 py-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <AvatarCircle
                      name={other?.name || "Friend"}
                      photoUrl={other?.photo_url}
                    />
                    <div className="min-w-0">
                      <p className="truncate font-heading text-2xl leading-tight text-green">
                        {other?.name || "Friend"}
                      </p>
                      <p className="truncate text-xs font-medium text-muted">
                        {languageLabel(other?.language, lang)}
                        {other?.joined_at ? ` · ${relativeShortDate(other.joined_at)}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {telHref ? (
                      <a
                        href={telHref}
                        className="inline-flex min-h-[40px] items-center justify-center rounded-full border-2 border-plum bg-white px-4 text-sm font-bold text-plum"
                      >
                        {t.call}
                      </a>
                    ) : (
                      <span
                        title={t.noPhone}
                        className="inline-flex min-h-[40px] items-center justify-center rounded-full border border-line-strong px-3 text-xs font-bold text-subtle"
                      >
                        {t.call}
                      </span>
                    )}
                    <Link
                      href={`/chat/${circle.id}`}
                      className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-plum px-4 text-sm font-bold text-white"
                    >
                      {t.chat}
                    </Link>
                  </div>
                </div>
              );
            })
          )}

          {panel === "friend" ? (
            <form
              onSubmit={handleAddFriend}
              className="pitaara-card space-y-3 rounded-3xl p-5"
            >
              <label htmlFor="add-friend-user" className="block text-sm font-bold text-ink">
                {t.inviteByUsername}
              </label>
              <input
                id="add-friend-user"
                type="text"
                required
                value={friendUsername}
                onChange={(e) => setFriendUsername(e.target.value.toLowerCase())}
                placeholder="e.g. dadi_ji"
                className="h-12 w-full rounded-xl border border-line-strong bg-white px-4 text-base text-ink"
              />
              <div className="grid grid-cols-2 gap-2">
                <BigButton variant="outline" onClick={() => setPanel("none")}>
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
              className="flex min-h-[58px] w-full items-center justify-center rounded-3xl border-2 border-dashed border-plum bg-transparent text-base font-bold text-plum transition hover:bg-primary-soft/50"
            >
              {t.addFriend}
            </button>
          )}
        </div>
      ) : (
        /* GROUPS TAB (div-7.png) */
        <div className="space-y-3">
          {joinedGroups.length === 0 ? (
            <div className="pitaara-card rounded-3xl p-5 text-center text-sm text-muted">
              {t.noGroupsYet}
            </div>
          ) : (
            joinedGroups.map((group) => (
              <div
                key={group.id}
                className="pitaara-card flex items-center justify-between gap-3 rounded-3xl px-4 py-3.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <AvatarCircle name={group.name || group.type} />
                  <div className="min-w-0">
                    <p className="truncate font-heading text-2xl leading-tight text-green">
                      {group.name || group.type}
                    </p>
                    <p className="truncate text-xs font-medium text-muted">
                      {group.members.length} {group.members.length === 1 ? "person" : "people"} ·{" "}
                      {formatRecapShort(group.recap_day, group.recap_time)}
                    </p>
                  </div>
                </div>
                <Link
                  href={`/chat/${group.id}`}
                  className="inline-flex min-h-[42px] shrink-0 items-center justify-center rounded-full bg-plum px-5 text-sm font-bold text-white"
                >
                  {t.open}
                </Link>
              </div>
            ))
          )}

          {panel === "group" ? (
            <form
              onSubmit={handleCreateGroup}
              className="pitaara-card space-y-3 rounded-3xl p-5"
            >
              <input
                type="text"
                required
                maxLength={60}
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Group name (e.g. Anu ki family)"
                className="h-12 w-full rounded-xl border border-line-strong bg-white px-4 text-base text-ink"
              />
              <div className="grid grid-cols-2 gap-2">
                {(["family", "friends"] as const).map((gType) => (
                  <button
                    key={gType}
                    type="button"
                    onClick={() => setGroupType(gType)}
                    className={`min-h-[42px] rounded-xl text-sm font-bold capitalize ${
                      groupType === gType
                        ? "bg-marigold text-ink"
                        : "bg-surface-muted text-muted"
                    }`}
                  >
                    {gType}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={groupDay}
                  onChange={(e) => setGroupDay(e.target.value as RecapDay)}
                  className="h-11 rounded-xl border border-line-strong bg-white px-3 text-sm font-semibold capitalize text-ink"
                >
                  {DAYS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <input
                  type="time"
                  value={groupTime}
                  onChange={(e) => setGroupTime(e.target.value)}
                  className="h-11 rounded-xl border border-line-strong bg-white px-3 text-sm font-semibold text-ink"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <BigButton variant="outline" onClick={() => setPanel("none")}>
                  {t.cancel}
                </BigButton>
                <BigButton type="submit" disabled={submitting}>
                  {submitting ? t.saving : t.createGroup}
                </BigButton>
              </div>
            </form>
          ) : panel === "join" ? (
            <form
              onSubmit={handleJoinCode}
              className="pitaara-card space-y-3 rounded-3xl p-5"
            >
              <label htmlFor="join-code-input" className="block text-sm font-bold text-ink">
                {t.joinInvite}
              </label>
              <input
                id="join-code-input"
                type="text"
                required
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder="ABCD2345 or invite URL"
                className="h-12 w-full rounded-xl border border-line-strong bg-white px-4 text-base text-ink"
              />
              <div className="grid grid-cols-2 gap-2">
                <BigButton variant="outline" onClick={() => setPanel("none")}>
                  {t.cancel}
                </BigButton>
                <BigButton type="submit" disabled={submitting}>
                  {submitting ? t.loading : t.open}
                </BigButton>
              </div>
            </form>
          ) : (
            <div className="space-y-3 pt-1">
              <BigButton variant="outline" onClick={() => setPanel("group")}>
                {t.createGroup}
              </BigButton>
              <BigButton variant="outline" onClick={() => setPanel("join")}>
                {t.joinInvite}
              </BigButton>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
