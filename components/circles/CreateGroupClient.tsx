"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { BigButton } from "@/components/BigButton";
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
        // Deduplicate all peers from joined circles (direct + groups)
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
        missing_usernames?: string[];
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
    <form onSubmit={handleSubmit} className="flex min-h-[calc(100dvh-4rem)] flex-col justify-between gap-5">
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label={t.back}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-xl font-bold text-ink shadow-sm"
          >
            ‹
          </button>
          <div>
            <h1 className="font-heading text-4xl leading-tight text-plum">
              {t.createGroup.replace(/^\+\s*/, "")}
            </h1>
            <p className="text-sm font-semibold text-ink">
              {t.sendToSubtitle}
            </p>
          </div>
        </div>

        {error ? <Message tone="error">{error}</Message> : null}

        {/* Group name + type + schedule */}
        <section className="pitaara-card space-y-3.5 rounded-3xl p-5">
          <div className="space-y-1">
            <label htmlFor="group-name" className="block text-sm font-bold text-ink">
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
              className="h-12 w-full rounded-xl border border-line-strong bg-white px-4 text-base text-ink"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(["family", "friends"] as const).map((gType) => (
              <button
                key={gType}
                type="button"
                onClick={() => setGroupType(gType)}
                className={`min-h-[44px] rounded-full text-sm font-bold capitalize transition ${
                  groupType === gType
                    ? "bg-marigold text-ink shadow-sm"
                    : "bg-surface-muted text-muted"
                }`}
              >
                {gType}
              </button>
            ))}
          </div>

          <div className="space-y-1">
            <p className="text-sm font-bold text-ink">{t.scheduleTitle}</p>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={recapDay}
                onChange={(e) => setRecapDay(e.target.value as RecapDay)}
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
                value={recapTime}
                onChange={(e) => setRecapTime(e.target.value)}
                className="h-11 rounded-xl border border-line-strong bg-white px-3 text-sm font-semibold text-ink"
              />
            </div>
          </div>
        </section>

        {/* Add friends by username */}
        <section className="space-y-2.5">
          <h2 className="text-sm font-bold text-ink">{t.inviteByUsername}</h2>
          <div className="flex gap-2">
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
              placeholder="e.g. papa_ji"
              className="h-11 flex-1 rounded-full bg-white px-4 text-sm text-ink shadow-sm"
            />
            <button
              type="button"
              onClick={handleAddExtraUsername}
              className="min-h-[44px] rounded-full bg-plum px-5 text-sm font-bold text-white"
            >
              Add
            </button>
          </div>

          {selectedUsernames.length > 0 ? (
            <div className="flex flex-wrap gap-2 pt-1">
              {selectedUsernames.map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => toggleUsername(u)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3.5 py-1.5 text-xs font-bold text-plum"
                >
                  <span>@{u}</span>
                  <span aria-hidden="true">×</span>
                </button>
              ))}
            </div>
          ) : null}
        </section>

        {/* Pick from existing friends */}
        <section className="space-y-2.5">
          <h2 className="text-sm font-bold text-ink">{t.friends}</h2>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="h-11 w-full rounded-full bg-white px-4 text-sm text-ink shadow-sm placeholder:text-subtle"
          />

          {loadingFriends ? (
            <p className="py-6 text-center text-sm text-muted">{t.loading}</p>
          ) : filteredFriends.length === 0 ? (
            <p className="pitaara-card rounded-3xl p-4 text-center text-sm text-muted">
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
                    className="pitaara-card flex w-full items-center justify-between gap-3 rounded-3xl px-4 py-3 text-left transition active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3">
                      <AvatarCircle name={friend.name} photoUrl={friend.photo_url} />
                      <div>
                        <p className="text-base font-bold text-ink">{friend.name}</p>
                        <p className="text-xs font-medium text-muted">
                          @{friend.username} · {languageLabel(friend.language, lang)}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 ${
                        checked
                          ? "border-plum bg-plum text-white"
                          : "border-ink/40 bg-white"
                      }`}
                    >
                      {checked ? "✓" : ""}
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
