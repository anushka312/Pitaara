"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { BigButton } from "@/components/BigButton";
import {
  CheckIcon,
  ChevronLeftIcon,
  ClockIcon,
  CloseIcon,
  SearchIcon,
} from "@/components/Icons";
import { Message } from "@/components/Message";
import { AvatarCircle } from "@/components/PitaaraArt";
import { useI18n } from "@/components/I18nProvider";
import { languageLabel } from "@/lib/format";
import type { RecapDay } from "@/lib/types";

interface CircleMemberSummary {
  user_id: string;
  username: string;
  name: string;
  language?: string;
  photo_url?: string | null;
}

interface CircleItem {
  id: string;
  type: "direct" | "family" | "friends";
  my_status: "invited" | "joined";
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

export function CreateGroupClient({ myUserId }: { myUserId: string }) {
  const router = useRouter();
  const { t, lang } = useI18n();
  const [groupName, setGroupName] = useState("");
  const [groupType, setGroupType] = useState<"family" | "friends">("family");
  const [recapDay, setRecapDay] = useState<RecapDay>("sunday");
  const [recapTime, setRecapTime] = useState("18:00");
  const [friends, setFriends] = useState<CircleMemberSummary[]>([]);
  const [loadingFriends, setLoadingFriends] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedUsernames, setSelectedUsernames] = useState<string[]>([]);
  const [extraUsername, setExtraUsername] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/circles")
      .then(async (res) => {
        const data = (await res.json()) as { circles?: CircleItem[] };
        if (cancelled || !res.ok) return;
        const map = new Map<string, CircleMemberSummary>();
        for (const circle of data.circles ?? []) {
          if (circle.my_status !== "joined") continue;
          for (const member of circle.members) {
            if (member.user_id !== myUserId && !map.has(member.username)) {
              map.set(member.username, member);
            }
          }
        }
        setFriends(Array.from(map.values()));
      })
      .finally(() => {
        if (!cancelled) setLoadingFriends(false);
      });
    return () => {
      cancelled = true;
    };
  }, [myUserId]);

  const query = search.trim().toLowerCase();
  const filteredFriends = useMemo(() => {
    if (!query) return friends;
    return friends.filter(
      (f) =>
        f.name.toLowerCase().includes(query) ||
        f.username.toLowerCase().includes(query)
    );
  }, [friends, query]);

  function toggleUsername(username: string) {
    setSelectedUsernames((prev) =>
      prev.includes(username)
        ? prev.filter((u) => u !== username)
        : [...prev, username]
    );
  }

  function handleAddExtraUsername() {
    const cleaned = extraUsername.trim().toLowerCase().replace(/^@/, "");
    if (!cleaned) return;
    if (!/^[a-z0-9_]{3,30}$/.test(cleaned)) {
      setError("Username must be 3–30 lowercase letters, numbers, or underscores.");
      return;
    }
    setError(null);
    if (!selectedUsernames.includes(cleaned)) {
      setSelectedUsernames((prev) => [...prev, cleaned]);
    }
    setExtraUsername("");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!groupName.trim()) {
      setError("Please give your group a name.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/circles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: groupType,
          name: groupName.trim(),
          usernames: selectedUsernames,
          recap_day: recapDay,
          recap_time: recapTime,
          timezone: "Asia/Kolkata",
        }),
      });
      const data = (await res.json()) as {
        circle?: { id: string };
        error?: string;
      };
      if (!res.ok || !data.circle) {
        setError(data.error ?? t.errorGeneric);
        return;
      }
      router.push(`/chat/${data.circle.id}`);
      router.refresh();
    } catch {
      setError(t.errorGeneric);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex min-h-[calc(100dvh-5rem)] flex-col justify-between gap-6 animate-pitaara-fade-up"
    >
      <div className="space-y-5">
        <div className="flex items-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label={t.back}
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-white text-ink shadow-xs transition hover:border-plum/30 hover:text-plum active:scale-95"
          >
            <ChevronLeftIcon className="h-5 w-5" />
          </button>
          <div>
            <h1 className="font-title text-[1.7rem] font-extrabold leading-tight tracking-[-0.03em] text-ink">
              {t.createGroup.replace(/^\+\s*/, "")}
            </h1>
            <p className="text-xs font-medium text-muted">
              {t.sendToSubtitle}
            </p>
          </div>
        </div>

        {error ? <Message tone="error">{error}</Message> : null}

        <section className="pitaara-card space-y-4 rounded-[28px] p-5">
          <div className="space-y-1.5">
            <label htmlFor="group-name" className="block text-[13px] font-bold text-ink">
              Group name
            </label>
            <input
              id="group-name"
              type="text"
              required
              maxLength={60}
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="e.g. Anu ki family"
              className="pitaara-input h-12 w-full rounded-2xl px-4 text-[15px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {(["family", "friends"] as const).map((gType) => (
              <button
                key={gType}
                type="button"
                onClick={() => setGroupType(gType)}
                className={`min-h-[44px] cursor-pointer rounded-2xl text-sm font-bold capitalize transition-all ${
                  groupType === gType
                    ? "bg-gradient-to-b from-[#FFD269] to-[#F5AA22] text-[#3E2400] shadow-xs"
                    : "bg-surface-muted text-muted hover:text-ink"
                }`}
              >
                {gType}
              </button>
            ))}
          </div>

          <div className="space-y-1.5 pt-1">
            <p className="inline-flex items-center gap-1.5 text-[13px] font-bold text-ink">
              <ClockIcon className="h-3.5 w-3.5 text-plum" />
              <span>{t.scheduleTitle}</span>
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={recapDay}
                onChange={(e) => setRecapDay(e.target.value as RecapDay)}
                className="pitaara-input h-11 rounded-2xl px-3.5 text-sm font-semibold capitalize"
              >
                {DAYS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <input
                type="time"
                value={recapTime}
                onChange={(e) => setRecapTime(e.target.value)}
                className="pitaara-input h-11 rounded-2xl px-3.5 text-sm font-semibold"
              />
            </div>
          </div>
        </section>

        {/* Add by username */}
        <section className="space-y-2.5">
          <h2 className="text-[13px] font-bold text-ink">{t.inviteByUsername}</h2>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-sm font-bold text-subtle">
                @
              </span>
              <input
                type="text"
                value={extraUsername}
                onChange={(e) => setExtraUsername(e.target.value.toLowerCase())}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddExtraUsername();
                  }
                }}
                placeholder="papa_ji"
                className="pitaara-input h-11 w-full rounded-2xl pr-4 pl-8 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={handleAddExtraUsername}
              className="min-h-[44px] cursor-pointer rounded-2xl bg-plum px-5 text-sm font-bold text-white shadow-xs transition hover:bg-plum-hover active:scale-95"
            >
              Add
            </button>
          </div>

          {selectedUsernames.length > 0 ? (
            <div className="flex flex-wrap gap-2 pt-0.5">
              {selectedUsernames.map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => toggleUsername(u)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1.5 text-xs font-bold text-plum transition hover:bg-[#F3D5E4]"
                >
                  <span>@{u}</span>
                  <CloseIcon className="h-3 w-3" />
                </button>
              ))}
            </div>
          ) : null}
        </section>

        {/* Pick from existing friends */}
        <section className="space-y-2.5">
          <h2 className="text-[13px] font-bold text-ink">{t.friends}</h2>
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-subtle" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="pitaara-input h-11 w-full rounded-2xl pr-4 pl-10 text-sm"
            />
          </div>

          {loadingFriends ? (
            <p className="py-6 text-center text-sm font-medium text-muted">{t.loading}</p>
          ) : filteredFriends.length === 0 ? (
            <p className="pitaara-card rounded-2xl p-4 text-center text-sm text-muted">
              {t.noFriendsYet}
            </p>
          ) : (
            <div className="space-y-2">
              {filteredFriends.map((friend) => {
                const checked = selectedUsernames.includes(friend.username);
                return (
                  <button
                    key={friend.user_id}
                    type="button"
                    onClick={() => toggleUsername(friend.username)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-[22px] border px-4 py-3 text-left transition-all active:scale-[0.985] ${
                      checked
                        ? "border-plum/40 bg-primary-soft/60 shadow-xs"
                        : "pitaara-card-interactive"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <AvatarCircle name={friend.name} photoUrl={friend.photo_url} />
                      <div className="min-w-0">
                        <p className="truncate font-title text-[15px] font-bold text-ink">
                          {friend.name}
                        </p>
                        <p className="truncate text-xs font-medium text-muted">
                          @{friend.username} · {languageLabel(friend.language, lang)}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-[1.8px] transition-all ${
                        checked
                          ? "scale-105 border-plum bg-plum text-white"
                          : "border-line-strong bg-white"
                      }`}
                    >
                      {checked ? <CheckIcon className="h-3.5 w-3.5" /> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <div className="pt-2">
        <BigButton type="submit" disabled={submitting || !groupName.trim()}>
          {submitting
            ? t.saving
            : selectedUsernames.length > 0
            ? `Create group (${selectedUsernames.length} invited)`
            : t.createGroup.replace(/^\+\s*/, "")}
        </BigButton>
      </div>
    </form>
  );
}
