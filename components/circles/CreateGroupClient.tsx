"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { ChevronLeftIcon } from "@/components/Icons";
import { Message } from "@/components/Message";
import { AvatarCircle } from "@/components/PitaaraArt";
import { SectionHeader } from "@/components/SectionHeader";
import { SegmentedToggle } from "@/components/SegmentedToggle";
import {
  COMMON_TIMEZONES,
  DEFAULT_RECAP_DAY,
  DEFAULT_TIMEZONE,
  RECAP_DAY_OPTIONS,
} from "@/lib/circles";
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

/**
 * CreateGroup screen wired to POST /api/circles with full 7-day, 18:00 default,
 * and timezone picker.
 */
export function CreateGroupClient({ myUserId }: { myUserId: string }) {
  const router = useRouter();
  const [groupName, setGroupName] = useState("");
  const [groupType, setGroupType] = useState<"family" | "friends">("family");
  const [recapDay, setRecapDay] = useState<RecapDay>(DEFAULT_RECAP_DAY);
  const [recapTime, setRecapTime] = useState("18:00");
  const [timezone, setTimezone] = useState(DEFAULT_TIMEZONE);
  const [friends, setFriends] = useState<CircleMemberSummary[]>([]);
  const [loadingFriends, setLoadingFriends] = useState(true);
  const [selectedUsernames, setSelectedUsernames] = useState<string[]>([]);
  const [showAddMember, setShowAddMember] = useState(false);
  const [extraUsername, setExtraUsername] = useState("");
  const [searchResults, setSearchResults] = useState<
    Array<{ id: string; username: string; name: string; photo_url: string | null }>
  >([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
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

  const cleanedExtra = extraUsername.trim().toLowerCase().replace(/^@/, "");

  useEffect(() => {
    if (!showAddMember || cleanedExtra.length < 2) {
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearchingUsers(true);
      try {
        const res = await fetch(
          `/api/users/search?q=${encodeURIComponent(cleanedExtra)}`
        );
        const data = (await res.json()) as {
          users?: Array<{
            id: string;
            username: string;
            name: string;
            photo_url: string | null;
          }>;
        };
        if (!cancelled && res.ok) {
          setSearchResults(data.users ?? []);
        }
      } catch {
        if (!cancelled) setSearchResults([]);
      } finally {
        if (!cancelled) setSearchingUsers(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [cleanedExtra, showAddMember]);

  function toggleUsername(username: string) {
    setSelectedUsernames((prev) =>
      prev.includes(username) ? prev.filter((u) => u !== username) : [...prev, username]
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
    setShowAddMember(false);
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
          timezone,
        }),
      });
      const data = (await res.json()) as { circle?: { id: string }; error?: string };
      if (!res.ok || !data.circle) {
        setError(data.error ?? "Could not create group.");
        return;
      }
      router.push(`/chat/${data.circle.id}`);
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex min-h-dvh flex-col">
      <header className="flex h-[72px] flex-none items-center gap-3">
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Back"
          className="flex h-[44px] w-[44px] flex-none cursor-pointer items-center justify-center rounded-full border border-[#F1E6D6] bg-white p-0 text-[#1F1A1D]"
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </button>
        <h1 className="m-0 flex-1 text-[18px] font-extrabold text-[#1F1A1D]">
          New group
        </h1>
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-4 pt-1 pb-4">
        {error ? <Message tone="error">{error}</Message> : null}

        <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[#1F1A1D]">
          Group name
          <input
            type="text"
            required
            maxLength={60}
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            placeholder="Anu ki family"
            className="pitaara-input h-[50px] px-[14px]"
          />
        </label>

        <div className="flex flex-col gap-[6px]">
          <SectionHeader title="Type" />
          <SegmentedToggle
            ariaLabel="Group type"
            value={groupType}
            onChange={setGroupType}
            options={[
              { value: "family", label: "Family" },
              { value: "friends", label: "Friends" },
            ]}
          />
        </div>

        <div className="grid grid-cols-2 gap-[10px]">
          <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[#1F1A1D]">
            Box opens on
            <select
              aria-label="Recap day"
              value={recapDay}
              onChange={(e) => setRecapDay(e.target.value as RecapDay)}
              className="pitaara-input h-[50px] px-3"
            >
              {RECAP_DAY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[#1F1A1D]">
            Time
            <input
              type="time"
              value={recapTime}
              onChange={(e) => setRecapTime(e.target.value)}
              className="pitaara-input h-[50px] px-[14px]"
            />
          </label>
        </div>

        <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[#1F1A1D]">
          Timezone
          <select
            aria-label="Timezone"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="pitaara-input h-[50px] px-3"
          >
            {COMMON_TIMEZONES.map((tz) => (
              <option key={tz.value} value={tz.value}>
                {tz.label}
              </option>
            ))}
          </select>
        </label>

        <SectionHeader
          title="Members"
          action={
            <button
              type="button"
              onClick={() => setShowAddMember((v) => !v)}
              className="cursor-pointer border-0 bg-transparent p-0 text-[13px] font-bold text-[#B8430A]"
            >
              + Add
            </button>
          }
        />

        {showAddMember ? (
          <div className="flex flex-col gap-2">
            <div className="flex gap-2">
              <input
                type="text"
                value={extraUsername}
                onChange={(e) => setExtraUsername(e.target.value.toLowerCase())}
                placeholder="Search name or username"
                autoCapitalize="none"
                autoCorrect="off"
                className="pitaara-input h-[46px] flex-1 px-3.5"
              />
              <button
                type="button"
                onClick={handleAddExtraUsername}
                className="pitaara-btn-primary h-[46px] cursor-pointer rounded-[12px] px-4 text-[14px] font-bold text-white"
              >
                Add
              </button>
            </div>
            {cleanedExtra.length >= 2 && searchingUsers ? (
              <div className="pitaara-card px-3.5 py-2.5 text-[12px] text-[#554D52]">
                Searching…
              </div>
            ) : cleanedExtra.length >= 2 && searchResults.length > 0 ? (
              <div className="pitaara-card overflow-hidden">
                {searchResults.map((person, idx) => (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => {
                      if (!selectedUsernames.includes(person.username)) {
                        setSelectedUsernames((prev) => [...prev, person.username]);
                      }
                      setExtraUsername("");
                      setSearchResults([]);
                      setShowAddMember(false);
                    }}
                    className={`flex min-h-[56px] w-full cursor-pointer items-center gap-3 border-0 bg-white px-3.5 text-left ${
                      idx > 0 ? "border-t border-[#F1E6D6]" : ""
                    }`}
                  >
                    <AvatarCircle name={person.name} photoUrl={person.photo_url} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14px] font-semibold text-[#1F1A1D]">
                        {person.name}
                      </div>
                      <div className="truncate text-[12px] text-[#554D52]">
                        @{person.username}
                      </div>
                    </div>
                    <span className="text-[12px] font-bold text-[#B8430A]">+ Add</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {loadingFriends ? (
          <p className="py-4 text-center text-[14px] text-[#554D52]">Loading…</p>
        ) : friends.length === 0 && selectedUsernames.length === 0 ? (
          <div className="pitaara-card px-[14px] py-5 text-center text-[13px] text-[#554D52]">
            Tap “+ Add” to invite someone by username, or share the invite link later.
          </div>
        ) : (
          <div className="pitaara-card overflow-hidden">
            {friends.map((friend, idx) => {
              const checked = selectedUsernames.includes(friend.username);
              return (
                <label
                  key={friend.user_id}
                  className={`flex min-h-[68px] cursor-pointer items-center gap-3 px-[14px] ${
                    idx > 0 ? "border-t border-[#F1E6D6]" : ""
                  }`}
                >
                  <AvatarCircle name={friend.name} photoUrl={friend.photo_url} />
                  <div className="min-w-0 flex-1 leading-[1.45]">
                    <div className="truncate font-semibold text-[#1F1A1D]">
                      {friend.name}
                    </div>
                    <div className="truncate text-[13px] text-[#554D52]">
                      @{friend.username}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleUsername(friend.username)}
                    aria-label={friend.name}
                    className="h-[22px] w-[22px] shrink-0 accent-[#B8430A]"
                  />
                </label>
              );
            })}
            {selectedUsernames
              .filter((u) => !friends.some((f) => f.username === u))
              .map((u, idx) => (
                <div
                  key={u}
                  className={`flex min-h-[68px] items-center gap-3 px-[14px] ${
                    friends.length > 0 || idx > 0 ? "border-t border-[#F1E6D6]" : ""
                  }`}
                >
                  <AvatarCircle name={u} />
                  <div className="min-w-0 flex-1 leading-[1.45]">
                    <div className="truncate font-semibold text-[#1F1A1D]">@{u}</div>
                    <div className="text-[13px] text-[#554D52]">Added by username</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleUsername(u)}
                    className="cursor-pointer border-0 bg-transparent text-[13px] font-bold text-[#B8430A]"
                  >
                    Remove
                  </button>
                </div>
              ))}
          </div>
        )}
      </main>

      <div className="flex flex-none flex-col gap-[10px] pt-3 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
        <BigButton type="submit" disabled={submitting || !groupName.trim()}>
          {submitting ? "Creating…" : "Create group"}
        </BigButton>
      </div>
    </form>
  );
}
