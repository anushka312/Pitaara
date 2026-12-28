"use client";

import Link from "next/link";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { PhoneIcon, PlusIcon } from "@/components/Icons";
import { Message } from "@/components/Message";
import { AvatarCircle, GroupAvatar } from "@/components/PitaaraArt";
import { SegmentedToggle } from "@/components/SegmentedToggle";
import { useI18n } from "@/components/I18nProvider";
import { useProfileSheet } from "@/components/profile/ProfileProvider";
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

/**
 * Exact People & Groups screens from pitaara-ui_(1).html.
 */
export function PeopleClient({
  myUserId,
  initialTab = "friends",
}: {
  myUserId: string;
  initialTab?: "friends" | "groups";
}) {
  const { t, lang } = useI18n();
  const { openProfile } = useProfileSheet();
  const [tab, setTab] = useState<"friends" | "groups">(initialTab);
  const [circles, setCircles] = useState<CircleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showJoin, setShowJoin] = useState(false);
  const [inviteCode, setInviteCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [liveNotice, setLiveNotice] = useState<string | null>(null);
  const seenInviteIdsRef = useRef<Set<string>>(new Set());
  const loadedOnceRef = useRef(false);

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
      const nextCircles = data.circles ?? [];
      seenInviteIdsRef.current = new Set(
        nextCircles.filter((c) => c.my_status === "invited").map((c) => c.id)
      );
      loadedOnceRef.current = true;
      setCircles(nextCircles);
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
        else {
          const nextCircles = data.circles ?? [];
          seenInviteIdsRef.current = new Set(
            nextCircles.filter((c) => c.my_status === "invited").map((c) => c.id)
          );
          loadedOnceRef.current = true;
          setCircles(nextCircles);
        }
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

  // Lightweight live polling (every 12s while tab is visible) for incoming friend/group invites
  useEffect(() => {
    let active = true;
    const poll = async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (!loadedOnceRef.current) return;
      try {
        const res = await fetch("/api/circles");
        if (!active || !res.ok) return;
        const data = (await res.json()) as { circles?: CircleItem[] };
        const nextCircles = data.circles ?? [];
        const nextInvites = nextCircles.filter((c) => c.my_status === "invited");
        const hasNewInvite = nextInvites.some((c) => !seenInviteIdsRef.current.has(c.id));
        if (hasNewInvite) {
          setLiveNotice("New invite received!");
          setTimeout(() => setLiveNotice(null), 4000);
        }
        seenInviteIdsRef.current = new Set(nextInvites.map((c) => c.id));
        setCircles(nextCircles);
      } catch {
        // Ignore transient polling errors
      }
    };
    const interval = setInterval(() => void poll(), 12000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const pendingInvites = circles.filter((c) => c.my_status === "invited");
  const joinedDirect = circles.filter((c) => c.my_status === "joined" && c.type === "direct");
  const joinedGroups = circles.filter((c) => c.my_status === "joined" && c.type !== "direct");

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
      setShowJoin(false);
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
    <div className="flex min-h-[calc(100dvh-6rem)] flex-col gap-4">
      <header className="flex h-[72px] flex-none items-center gap-3">
        <h1 className="m-0 flex-1 text-[26px] font-extrabold text-[#1F1A1D]">
          {t.peopleTitle}
        </h1>
        <Link
          href={tab === "groups" ? "/people/create-group" : "/add-friend"}
          aria-label={tab === "groups" ? t.createGroup : t.addFriend}
          className="flex h-[44px] w-[44px] flex-none items-center justify-center rounded-full border border-[#F1E6D6] bg-white text-[#1F1A1D]"
        >
          <PlusIcon className="h-5 w-5" />
        </Link>
      </header>

      <SegmentedToggle
        ariaLabel="People tabs"
        value={tab}
        onChange={(next) => {
          setTab(next);
          setShowJoin(false);
        }}
        options={[
          { value: "friends", label: t.friends },
          { value: "groups", label: t.groups },
        ]}
      />

      {liveNotice ? <Message tone="info">{liveNotice}</Message> : null}
      {error ? <Message tone="error">{error}</Message> : null}
      {success ? <Message tone="success">{success}</Message> : null}

      {pendingInvites.length > 0 ? (
        <section className="rounded-[18px] border border-[#F0D48A] bg-[#FFF3C9] p-3.5">
          <div className="mb-2 text-[12px] font-bold uppercase tracking-wider text-[#1F1A1D]">
            Pending invites
          </div>
          <div className="flex flex-col gap-2">
            {pendingInvites.map((invite) => {
              const other =
                invite.type === "direct"
                  ? invite.members.find((m) => m.user_id !== myUserId)
                  : invite.members.find((m) => m.user_id === invite.created_by) ?? null;
              const title =
                invite.name ||
                (invite.type === "direct" ? other?.name : null) ||
                invite.type;
              const profileTarget = other?.username ?? null;
              return (
                <div
                  key={invite.id}
                  className="flex items-center justify-between gap-3 rounded-[14px] border border-[#F1E6D6] bg-white px-3 py-2.5"
                >
                  {profileTarget ? (
                    <button
                      type="button"
                      onClick={() => openProfile(profileTarget)}
                      aria-label={`Open ${other?.name || title}’s profile`}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 border-0 bg-transparent p-0 text-left"
                    >
                      <AvatarCircle name={title} photoUrl={other?.photo_url} size="sm" />
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[#1F1A1D]">
                          {title}
                        </div>
                        {invite.type !== "direct" && other?.name ? (
                          <div className="truncate text-[11px] text-[#554D52]">
                            Invited by {other.name}
                          </div>
                        ) : null}
                      </div>
                    </button>
                  ) : (
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <AvatarCircle name={title} photoUrl={other?.photo_url} size="sm" />
                      <span className="truncate font-semibold text-[#1F1A1D]">{title}</span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleAcceptInvite(invite.id)}
                    className="h-9 shrink-0 cursor-pointer rounded-[10px] bg-[#2F6B1F] px-3.5 text-[13px] font-semibold text-white"
                  >
                    Accept
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {loading ? (
        <div className="pitaara-card overflow-hidden">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className={`flex min-h-[68px] animate-pulse items-center gap-3 px-[14px] ${
                i > 0 ? "border-t border-[#F1E6D6]" : ""
              }`}
            >
              <div className="h-[44px] w-[44px] rounded-full bg-[#F3EEE9]" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-24 rounded bg-[#F3EEE9]" />
                <div className="h-3 w-32 rounded bg-[#F3EEE9]" />
              </div>
            </div>
          ))}
        </div>
      ) : tab === "friends" ? (
        joinedDirect.length === 0 ? (
          <div className="pitaara-card px-4 py-8 text-center">
            <p className="text-[14px] text-[#554D52]">{t.noFriendsYet}</p>
            <Link href="/add-friend" className="mt-4 block">
              <BigButton variant="primary">Add a person</BigButton>
            </Link>
          </div>
        ) : (
          <div className="pitaara-card overflow-hidden">
            {joinedDirect.map((circle, idx) => {
              const other =
                circle.members.find((m) => m.user_id !== myUserId) ?? circle.members[0];
              const telHref = sanitizeTelHref(other?.phone);
              return (
                <div
                  key={circle.id}
                  className={`flex min-h-[68px] items-center gap-3 px-[14px] ${
                    idx > 0 ? "border-t border-[#F1E6D6]" : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => other?.username && openProfile(other.username)}
                    aria-label={`Open ${other?.name || "Friend"}’s profile`}
                    className="flex-none cursor-pointer border-0 bg-transparent p-0"
                  >
                    <AvatarCircle
                      name={other?.name || "Friend"}
                      photoUrl={other?.photo_url}
                    />
                  </button>
                  <div className="min-w-0 flex-1 leading-[1.45]">
                    <button
                      type="button"
                      onClick={() => other?.username && openProfile(other.username)}
                      className="block max-w-full cursor-pointer truncate border-0 bg-transparent p-0 text-left font-semibold text-[#1F1A1D]"
                    >
                      {other?.name || "Friend"}
                    </button>
                    <Link
                      href={`/chat/${circle.id}`}
                      className="block truncate text-[13px] text-[#554D52]"
                    >
                      {languageLabel(other?.language, lang)}
                      {other?.joined_at ? ` · ${relativeShortDate(other.joined_at)}` : ""}
                    </Link>
                  </div>
                  {telHref ? (
                    <a
                      href={telHref}
                      aria-label={`Call ${other?.name || "Friend"}`}
                      className="flex h-[44px] w-[44px] flex-none items-center justify-center rounded-full border border-[#E6F2D5] bg-[#E6F2D5] text-[#2F6B1F]"
                    >
                      <PhoneIcon className="h-[18px] w-[18px]" />
                    </a>
                  ) : (
                    <Link
                      href={`/chat/${circle.id}`}
                      aria-label={`Chat with ${other?.name || "Friend"}`}
                      className="flex h-[44px] w-[44px] flex-none items-center justify-center rounded-full border border-[#E6F2D5] bg-[#E6F2D5] text-[#2F6B1F]"
                    >
                      <PhoneIcon className="h-[18px] w-[18px]" />
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="flex flex-1 flex-col gap-4">
          {joinedGroups.length === 0 ? (
            <div className="pitaara-card px-4 py-8 text-center">
              <p className="text-[14px] text-[#554D52]">{t.noGroupsYet}</p>
            </div>
          ) : (
            <div className="pitaara-card overflow-hidden">
              {joinedGroups.map((group, idx) => (
                <Link
                  key={group.id}
                  href={`/chat/${group.id}`}
                  className={`flex min-h-[68px] items-center gap-3 px-[14px] ${
                    idx > 0 ? "border-t border-[#F1E6D6]" : ""
                  }`}
                >
                  <GroupAvatar
                    name={group.name || group.type}
                    members={group.members.map((m) => ({
                      name: m.name,
                      photo_url: m.photo_url,
                    }))}
                  />
                  <div className="min-w-0 flex-1 leading-[1.45]">
                    <div className="truncate font-semibold text-[#1F1A1D]">
                      {group.name || group.type}
                    </div>
                    <div className="truncate text-[13px] text-[#554D52]">
                      {group.members.length}{" "}
                      {group.members.length === 1 ? "person" : "people"} · opens{" "}
                      {formatRecapShort(group.recap_day, group.recap_time)}
                    </div>
                  </div>
                  <span aria-hidden="true" className="text-[20px] text-[#9A9195]">
                    ›
                  </span>
                </Link>
              ))}
            </div>
          )}

          <div className="flex-1" />

          {showJoin ? (
            <form onSubmit={handleJoinCode} className="pitaara-card flex flex-col gap-3 p-4">
              <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[#1F1A1D]">
                Invite link or code
                <input
                  type="text"
                  required
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder="ABCD2345 or invite URL"
                  className="pitaara-input h-[50px] px-[14px]"
                />
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <BigButton variant="secondary" onClick={() => setShowJoin(false)}>
                  Cancel
                </BigButton>
                <BigButton type="submit" disabled={submitting}>
                  {submitting ? "Joining…" : "Join"}
                </BigButton>
              </div>
            </form>
          ) : (
            <div className="flex flex-col gap-[10px]">
              <Link href="/people/create-group" className="block">
                <BigButton variant="primary">{t.createGroup}</BigButton>
              </Link>
              <BigButton variant="secondary" onClick={() => setShowJoin(true)}>
                {t.joinInvite}
              </BigButton>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
