"use client";

import Link from "next/link";
import { type ChangeEvent, type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import {
  ChevronLeftIcon,
  ImageIcon,
  MicIcon,
  PhoneIcon,
  SendIcon,
} from "@/components/Icons";
import { Message } from "@/components/Message";
import { useI18n } from "@/components/I18nProvider";
import { useProfileSheet } from "@/components/profile/ProfileProvider";
import { RecordModal } from "@/components/record/RecordModal";
import { COMMON_TIMEZONES, DEFAULT_TIMEZONE, RECAP_DAY_OPTIONS } from "@/lib/circles";
import { formatRecapShort, languageLabel, sanitizeTelHref } from "@/lib/format";
import { shareOrCopyInvite } from "@/lib/share";
import type { RecapDay } from "@/lib/types";

interface ChatMember {
  user_id: string;
  name: string;
  username: string;
  phone?: string | null;
  language?: string;
}

interface ChatPost {
  id: string;
  circle_id: string;
  sender_id: string;
  kind: "voice" | "text";
  original_text: string | null;
  delivery: "now" | "recap";
  status: "draft" | "shared";
  translation_status?: "none" | "processing" | "ready" | "unavailable" | null;
  translation_error?: string | null;
  audio_url: string | null;
  photo_url: string | null;
  is_mine: boolean;
  saved_by_me?: boolean;
  translation?: TranslationCache | null;
  sender: {
    id: string;
    name: string;
    username: string;
    phone?: string | null;
    photo_url?: string | null;
  } | null;
}

interface TranslationCache {
  text: string;
  audio_url: string | null;
  use_original?: boolean;
  translation_unavailable?: boolean;
}

/**
 * Exact Chat & GroupChat screens from pitaara-ui_(1).html:
 * - Header: Back circle, title + subtitle, green Call circle
 * - Group banner: #FFF3C9 with #F0D48A border ("N moments in the box · opens Sunday ›")
 * - Bubbles: 280px wide, left white (#1F1A1D), right #B8430A (white text), #F3EEE9 play circle
 * - Composer: white bar with #F1E6D6 top border, 44px photo circle, 22px pill input, 52px #B8430A mic/send circle
 */
export function ChatClient({
  circleId,
  circleName,
  circleType,
  inviteCode,
  recapDay,
  recapTime,
  timezone = DEFAULT_TIMEZONE,
  isCreator = false,
  members,
  myUserId,
}: {
  circleId: string;
  circleName: string;
  circleType: "direct" | "family" | "friends";
  inviteCode: string;
  recapDay: string;
  recapTime: string;
  timezone?: string;
  isCreator?: boolean;
  members: ChatMember[];
  myUserId: string;
}) {
  const { t, lang } = useI18n();
  const { openProfile } = useProfileSheet();
  const [posts, setPosts] = useState<ChatPost[]>([]);
  const [waitingCount, setWaitingCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [translations, setTranslations] = useState<Record<string, TranslationCache>>({});
  const [showOriginal, setShowOriginal] = useState<Record<string, boolean>>({});
  const [translatingId, setTranslatingId] = useState<string | null>(null);

  const [textBody, setTextBody] = useState("");
  const [sending, setSending] = useState(false);
  const [recordOpen, setRecordOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [inviteUsername, setInviteUsername] = useState("");
  const [inviteStatus, setInviteStatus] = useState<string | null>(null);

  // Schedule state (creator can edit for existing family/friends circles)
  const [activeDay, setActiveDay] = useState<RecapDay>((recapDay as RecapDay) || "sunday");
  const [activeTime, setActiveTime] = useState(recapTime.slice(0, 5) || "18:00");
  const [activeTimezone, setActiveTimezone] = useState(timezone || DEFAULT_TIMEZONE);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [scheduleStatus, setScheduleStatus] = useState<string | null>(null);

  // In-app live update toast
  const [liveNotice, setLiveNotice] = useState<string | null>(null);
  const seenPostIdsRef = useRef<Set<string>>(new Set());
  const autoTranslateAttemptedRef = useRef<Set<string>>(new Set());
  const initialLoadedRef = useRef(false);

  const otherMember =
    circleType === "direct"
      ? members.find((m) => m.user_id !== myUserId) ?? members[0] ?? null
      : null;

  const directTelHref = sanitizeTelHref(otherMember?.phone);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [postsRes, recapRes] = await Promise.all([
        fetch(`/api/posts?circle_id=${encodeURIComponent(circleId)}&order=asc`),
        circleType !== "direct"
          ? fetch(`/api/recap?circle_id=${encodeURIComponent(circleId)}`)
          : Promise.resolve(null),
      ]);
      const postsData = (await postsRes.json()) as { posts?: ChatPost[]; error?: string };
      if (!postsRes.ok) {
        setError(postsData.error ?? t.errorGeneric);
        return;
      }
      const nextPosts = (postsData.posts ?? []).filter((p) => p.delivery !== "recap");
      seenPostIdsRef.current = new Set(nextPosts.map((p) => p.id));
      initialLoadedRef.current = true;
      setPosts(nextPosts);
      const seeded: Record<string, TranslationCache> = {};
      for (const p of nextPosts) {
        if (p.translation && p.translation.text) seeded[p.id] = p.translation;
      }
      if (Object.keys(seeded).length > 0) {
        setTranslations((prev) => ({ ...seeded, ...prev }));
      }
      if (recapRes?.ok) {
        const recapData = (await recapRes.json()) as {
          circles?: Array<{ waiting_count: number }>;
        };
        setWaitingCount(recapData.circles?.[0]?.waiting_count ?? 0);
      }
    } catch {
      setError(t.errorGeneric);
    } finally {
      setLoading(false);
    }
  }, [circleId, circleType, t.errorGeneric]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch(`/api/posts?circle_id=${encodeURIComponent(circleId)}&order=asc`),
      circleType !== "direct"
        ? fetch(`/api/recap?circle_id=${encodeURIComponent(circleId)}`)
        : Promise.resolve(null),
    ])
      .then(async ([postsRes, recapRes]) => {
        const postsData = (await postsRes.json()) as { posts?: ChatPost[]; error?: string };
        if (cancelled) return;
        if (!postsRes.ok) {
          setError(postsData.error ?? t.errorGeneric);
          return;
        }
        const nextPosts = (postsData.posts ?? []).filter((p) => p.delivery !== "recap");
        seenPostIdsRef.current = new Set(nextPosts.map((p) => p.id));
        initialLoadedRef.current = true;
        setPosts(nextPosts);
        const seeded: Record<string, TranslationCache> = {};
        for (const p of nextPosts) {
          if (p.translation && p.translation.text) seeded[p.id] = p.translation;
        }
        if (Object.keys(seeded).length > 0) {
          setTranslations((prev) => ({ ...seeded, ...prev }));
        }
        if (recapRes?.ok) {
          const recapData = (await recapRes.json()) as {
            circles?: Array<{ waiting_count: number }>;
          };
          if (!cancelled) setWaitingCount(recapData.circles?.[0]?.waiting_count ?? 0);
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
  }, [circleId, circleType, t.errorGeneric]);

  // Lightweight live polling (every 10s while tab is visible) for new messages & translation updates
  useEffect(() => {
    let active = true;
    const poll = async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (!initialLoadedRef.current) return;
      try {
        const [postsRes, recapRes] = await Promise.all([
          fetch(`/api/posts?circle_id=${encodeURIComponent(circleId)}&order=asc`),
          circleType !== "direct"
            ? fetch(`/api/recap?circle_id=${encodeURIComponent(circleId)}`)
            : Promise.resolve(null),
        ]);
        if (!active || !postsRes.ok) return;
        const postsData = (await postsRes.json()) as { posts?: ChatPost[] };
        const nextPosts = (postsData.posts ?? []).filter((p) => p.delivery !== "recap");
        const seeded: Record<string, TranslationCache> = {};
        for (const p of nextPosts) {
          if (p.translation && p.translation.text) seeded[p.id] = p.translation;
        }
        if (Object.keys(seeded).length > 0) {
          setTranslations((prev) => ({ ...seeded, ...prev }));
        }
        const brandNewFromOthers = nextPosts.filter(
          (p) => !seenPostIdsRef.current.has(p.id) && !p.is_mine
        );
        if (brandNewFromOthers.length > 0) {
          const senderName = brandNewFromOthers[0].sender?.name ?? "Someone";
          setLiveNotice(`New message from ${senderName}`);
          setTimeout(() => setLiveNotice(null), 4000);
        }
        seenPostIdsRef.current = new Set(nextPosts.map((p) => p.id));
        setPosts(nextPosts);
        if (recapRes?.ok) {
          const recapData = (await recapRes.json()) as {
            circles?: Array<{ waiting_count: number }>;
          };
          if (active) setWaitingCount(recapData.circles?.[0]?.waiting_count ?? 0);
        }
      } catch {
        // Ignore transient polling errors
      }
    };
    const interval = setInterval(() => void poll(), 10000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [circleId, circleType]);

  // Automatically translate incoming messages (and generate TTS audio) in the viewer's profile language
  useEffect(() => {
    let active = true;
    const targets = posts.filter((post) => {
      if (post.is_mine) return false;
      if (!post.original_text && !post.audio_url) return false;
      if (autoTranslateAttemptedRef.current.has(post.id)) return false;
      const existing = translations[post.id];
      if (existing?.text && (!post.audio_url || existing.audio_url || existing.use_original)) {
        return false;
      }
      return true;
    });

    if (targets.length === 0) return;

    for (const post of targets) {
      autoTranslateAttemptedRef.current.add(post.id);
    }

    queueMicrotask(async () => {
      for (const post of targets) {
        if (!active) break;
        try {
          const res = await fetch(`/api/posts/${post.id}/translation`);
          if (!res.ok || !active) continue;
          const data = (await res.json()) as {
            translation?: TranslationCache;
            translation_unavailable?: boolean;
          };
          if (data.translation && active) {
            setTranslations((prev) => ({
              ...prev,
              [post.id]: {
                ...data.translation!,
                translation_unavailable: Boolean(
                  data.translation_unavailable ?? data.translation?.translation_unavailable
                ),
              },
            }));
          }
        } catch {
          // Leave bubble tappable for manual retry
        }
      }
    });

    return () => {
      active = false;
    };
  }, [posts, translations]);

  async function handleSaveSchedule(e: FormEvent) {
    e.preventDefault();
    setSavingSchedule(true);
    setScheduleStatus(null);
    try {
      const res = await fetch("/api/circles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          circle_id: circleId,
          recap_day: activeDay,
          recap_time: activeTime,
          timezone: activeTimezone,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setScheduleStatus(data.error ?? "Could not update schedule.");
        return;
      }
      setScheduleStatus("Schedule saved!");
      setTimeout(() => setScheduleStatus(null), 2500);
    } catch {
      setScheduleStatus("Could not reach the server.");
    } finally {
      setSavingSchedule(false);
    }
  }

  async function handleTranslate(post: ChatPost) {
    if (translations[post.id]) {
      setShowOriginal((prev) => ({ ...prev, [post.id]: !prev[post.id] }));
      return;
    }
    setTranslatingId(post.id);
    try {
      const res = await fetch(`/api/posts/${post.id}/translation`);
      const data = (await res.json()) as {
        translation?: TranslationCache;
        translation_unavailable?: boolean;
        warning?: string | null;
        error?: string;
      };
      if (res.ok && data.translation) {
        setTranslations((prev) => ({
          ...prev,
          [post.id]: {
            ...data.translation!,
            translation_unavailable: Boolean(
              data.translation_unavailable ?? data.translation?.translation_unavailable
            ),
          },
        }));
        setShowOriginal((prev) => ({ ...prev, [post.id]: false }));
      } else {
        setError(data.error ?? t.errorGeneric);
      }
    } catch {
      setError(t.errorGeneric);
    } finally {
      setTranslatingId(null);
    }
  }

  async function handleSendText(e: FormEvent) {
    e.preventDefault();
    if (!textBody.trim()) return;
    setSending(true);
    setError(null);
    try {
      const createRes = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          circle_id: circleId,
          kind: "text",
          delivery: "now",
          original_text: textBody.trim(),
        }),
      });
      const createData = (await createRes.json()) as {
        post?: { id: string };
        error?: string;
      };
      if (!createRes.ok || !createData.post) {
        setError(createData.error ?? t.errorGeneric);
        return;
      }
      await fetch(`/api/posts/${createData.post.id}/share`, { method: "POST" });
      setTextBody("");
      await loadData();
    } catch {
      setError(t.errorGeneric);
    } finally {
      setSending(false);
    }
  }

  async function handlePhotoPick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSending(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("circle_id", circleId);
      formData.append("kind", "text");
      formData.append("delivery", "now");
      formData.append("photo", file);

      const createRes = await fetch("/api/posts", { method: "POST", body: formData });
      const createData = (await createRes.json()) as {
        post?: { id: string };
        error?: string;
      };
      if (!createRes.ok || !createData.post) {
        setError(createData.error ?? t.errorGeneric);
        return;
      }
      await fetch(`/api/posts/${createData.post.id}/share`, { method: "POST" });
      await loadData();
    } catch {
      setError(t.errorGeneric);
    } finally {
      setSending(false);
    }
  }

  async function handleInviteByUsername(e: FormEvent) {
    e.preventDefault();
    setInviteStatus(null);
    const res = await fetch("/api/circles/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        circle_id: circleId,
        username: inviteUsername.trim().toLowerCase(),
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (res.ok) {
      setInviteUsername("");
      setInviteStatus("Invite sent!");
    } else {
      setInviteStatus(data.error ?? t.errorGeneric);
    }
  }

  async function copyInvite() {
    const url = `${window.location.origin}/join/${inviteCode}`;
    const outcome = await shareOrCopyInvite({
      title: `Join ${circleName} on Pitaara`,
      text: `Use code ${inviteCode} or open this link to join ${circleName} on Pitaara.`,
      url,
    });
    if (outcome === "shared") {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } else if (outcome === "copied") {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } else {
      setInviteStatus(`Share link: ${url} (code: ${inviteCode})`);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col pb-[88px]">
      <header className="flex h-[72px] flex-none items-center gap-3">
        <Link
          href="/people"
          aria-label="Back"
          className="flex h-[44px] w-[44px] flex-none items-center justify-center rounded-full border border-[#F1E6D6] bg-white text-[#1F1A1D]"
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </Link>
        <div className="min-w-0 flex-1">
          {circleType === "direct" && otherMember?.username ? (
            <button
              type="button"
              onClick={() => openProfile(otherMember.username)}
              className="m-0 block max-w-full cursor-pointer truncate border-0 bg-transparent p-0 text-left text-[18px] font-extrabold leading-tight text-[#1F1A1D]"
            >
              {circleName}
            </button>
          ) : (
            <h1 className="m-0 truncate text-[18px] font-extrabold leading-tight text-[#1F1A1D]">
              {circleName}
            </h1>
          )}
          {circleType === "direct" ? (
            <div className="truncate text-[12px] font-medium text-[#554D52]">
              {t.readsIn(languageLabel(otherMember?.language, lang))}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setMembersOpen((o) => !o)}
              className="cursor-pointer border-0 bg-transparent p-0 text-[12px] font-medium text-[#554D52]"
            >
              {members.length} {members.length === 1 ? "person" : "people"}
            </button>
          )}
        </div>
        {directTelHref ? (
          <a
            href={directTelHref}
            aria-label={`Call ${circleName}`}
            className="flex h-[44px] w-[44px] flex-none items-center justify-center rounded-full border border-[#E6F2D5] bg-[#E6F2D5] text-[#2F6B1F]"
          >
            <PhoneIcon className="h-[18px] w-[18px]" />
          </a>
        ) : (
          <button
            type="button"
            onClick={() => setMembersOpen((o) => !o)}
            aria-label={`Info for ${circleName}`}
            className="flex h-[44px] w-[44px] flex-none cursor-pointer items-center justify-center rounded-full border border-[#E6F2D5] bg-[#E6F2D5] text-[#2F6B1F]"
          >
            <PhoneIcon className="h-[18px] w-[18px]" />
          </button>
        )}
      </header>

      <main className="flex min-h-0 flex-1 flex-col justify-end gap-3 pt-1 pb-3">
        {membersOpen && circleType !== "direct" ? (
          <div className="pitaara-card space-y-3 p-4 text-[14px]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="font-bold text-[#1F1A1D]">Members</div>
                <span className="rounded-[8px] bg-[#FAF6F0] px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wider text-[#554D52]">
                  {inviteCode}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void copyInvite()}
                className="cursor-pointer rounded-[10px] border-0 bg-[#FFE6CF] px-3 py-1.5 text-[12px] font-bold text-[#B8430A]"
              >
                {copied ? "Shared!" : "Share invite"}
              </button>
            </div>
            <ul className="divide-y divide-[#F1E6D6]">
              {members.map((m) => (
                <li key={m.user_id} className="py-1">
                  <button
                    type="button"
                    onClick={() => openProfile(m.username)}
                    className="flex w-full cursor-pointer items-center justify-between border-0 bg-transparent py-1.5 text-left"
                  >
                    <span className="font-semibold text-[#1F1A1D]">{m.name}</span>
                    <span className="text-[12px] text-[#554D52]">@{m.username}</span>
                  </button>
                </li>
              ))}
            </ul>
            <form onSubmit={handleInviteByUsername} className="flex gap-2">
              <input
                type="text"
                value={inviteUsername}
                onChange={(e) => setInviteUsername(e.target.value.toLowerCase())}
                placeholder="Invite by username"
                className="pitaara-input h-[42px] flex-1 px-3 text-[14px]"
              />
              <button
                type="submit"
                className="pitaara-btn-primary h-[42px] cursor-pointer rounded-[10px] px-4 text-[13px] font-bold text-white"
              >
                Add
              </button>
            </form>
            {inviteStatus ? (
              <p className="text-[12px] font-semibold text-[#2F6B1F]">{inviteStatus}</p>
            ) : null}

            {isCreator ? (
              <form
                onSubmit={(e) => void handleSaveSchedule(e)}
                className="space-y-2.5 border-t border-[#F1E6D6] pt-3"
              >
                <div className="text-[13px] font-bold text-[#1F1A1D]">
                  Edit box schedule
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="Recap day"
                    value={activeDay}
                    onChange={(e) => setActiveDay(e.target.value as RecapDay)}
                    className="pitaara-input h-[40px] px-2.5 text-[13px]"
                  >
                    {RECAP_DAY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="time"
                    aria-label="Recap time"
                    value={activeTime}
                    onChange={(e) => setActiveTime(e.target.value)}
                    className="pitaara-input h-[40px] px-2.5 text-[13px]"
                  />
                </div>
                <div className="flex gap-2">
                  <select
                    aria-label="Timezone"
                    value={activeTimezone}
                    onChange={(e) => setActiveTimezone(e.target.value)}
                    className="pitaara-input h-[40px] min-w-0 flex-1 px-2.5 text-[13px]"
                  >
                    {COMMON_TIMEZONES.map((tz) => (
                      <option key={tz.value} value={tz.value}>
                        {tz.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={savingSchedule}
                    className="pitaara-btn-primary h-[40px] shrink-0 cursor-pointer rounded-[10px] px-3.5 text-[13px] font-bold text-white disabled:opacity-55"
                  >
                    {savingSchedule ? "Saving…" : "Save"}
                  </button>
                </div>
                {scheduleStatus ? (
                  <p className="m-0 text-[12px] font-semibold text-[#2F6B1F]">
                    {scheduleStatus}
                  </p>
                ) : null}
              </form>
            ) : null}
          </div>
        ) : null}

        {liveNotice ? <Message tone="info">{liveNotice}</Message> : null}

        {circleType !== "direct" ? (
          <Link
            href={`/recap?circle_id=${circleId}`}
            className="flex h-[48px] flex-none items-center justify-center rounded-[14px] border border-[#F0D48A] bg-[#FFF3C9] px-4 text-[14px] font-semibold text-[#1F1A1D]"
          >
            {waitingCount} {waitingCount === 1 ? "moment" : "moments"} in the box · opens{" "}
            {formatRecapShort(activeDay, activeTime)} ›
          </Link>
        ) : null}

        <div className="flex-1" />

        {error ? <Message tone="error">{error}</Message> : null}

        {loading ? (
          <p className="py-10 text-center text-[14px] text-[#554D52]">{t.loading}</p>
        ) : posts.length === 0 ? (
          <div className="pitaara-card px-4 py-8 text-center text-[14px] text-[#554D52]">
            {t.noChatsYet}
          </div>
        ) : (
          posts.map((post) => {
            const tr = translations[post.id];
            const showOrig = Boolean(showOriginal[post.id]);
            const displayText = tr && !showOrig ? tr.text : post.original_text;
            const displayAudio =
              tr && !showOrig && tr.audio_url ? tr.audio_url : post.audio_url;

            return (
              <div
                key={post.id}
                onClick={() => {
                  if (
                    !post.is_mine &&
                    (post.original_text || post.audio_url) &&
                    translatingId !== post.id
                  ) {
                    void handleTranslate(post);
                  }
                }}
                className={`box-border flex w-[280px] flex-col gap-2 rounded-[18px] p-3 ${
                  post.is_mine
                    ? "self-end bg-[#B8430A] text-white"
                    : "self-start border border-[#FADCC2] bg-white text-[#1F1A1D]"
                }`}
              >
                {post.photo_url ? (
                  <div className="h-[130px] w-full flex-none overflow-hidden rounded-[12px] bg-[#E7DFD6]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={post.photo_url}
                      alt={post.original_text || "Photo"}
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : null}

                <div className="flex items-center gap-[10px]">
                  {displayAudio ? (
                    <AudioPlayer
                      src={displayAudio}
                      variant="iconOnly"
                      tone="bubble"
                      label={post.is_mine ? "You" : post.sender?.name ?? "Member"}
                    />
                  ) : null}
                  {displayText ? (
                    <div className="min-w-0 flex-1 whitespace-pre-wrap text-[15px] leading-[1.55]">
                      {displayText}
                    </div>
                  ) : null}
                </div>

                {!post.is_mine && translatingId === post.id ? (
                  <span className="text-[11px] opacity-70">Translating…</span>
                ) : !post.is_mine && post.translation_status === "processing" && !tr ? (
                  <span className="text-[11px] opacity-70">Processing translation…</span>
                ) : !post.is_mine &&
                  (tr?.translation_unavailable ||
                    post.translation_status === "unavailable" ||
                    post.translation_error) ? (
                  <span className="text-[11px] font-medium text-[#8C1C30]">
                    translation unavailable · playing original
                  </span>
                ) : !post.is_mine && tr && !tr.use_original ? (
                  <span className="text-[11px] opacity-70">
                    {showOrig ? "Showing original · tap for translated" : "Translated · tap for original"}
                  </span>
                ) : null}
              </div>
            );
          })
        )}
      </main>

      {/* Exact composer bar from #Chat / #GroupChat */}
      <form
        onSubmit={handleSendText}
        className="fixed right-0 bottom-0 left-0 z-20 mx-auto flex max-w-[390px] items-center gap-2 border-t border-[#F1E6D6] bg-white px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]"
      >
        <label
          aria-label="Add photo"
          className="flex h-[44px] w-[44px] flex-none cursor-pointer items-center justify-center rounded-full border border-[#F1E6D6] bg-white text-[#1F1A1D]"
        >
          <ImageIcon className="h-[19px] w-[19px]" />
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={(e) => void handlePhotoPick(e)}
            className="sr-only"
          />
        </label>

        <input
          type="text"
          aria-label="Message"
          placeholder={t.typeAMessage}
          value={textBody}
          onChange={(e) => setTextBody(e.target.value)}
          className="h-[44px] min-w-0 flex-1 rounded-[22px] border border-[#F1E6D6] bg-white px-4 text-[15px] text-[#1F1A1D]"
        />

        {textBody.trim() ? (
          <button
            type="submit"
            disabled={sending}
            aria-label="Send message"
            className="flex h-[52px] w-[52px] flex-none cursor-pointer items-center justify-center rounded-full border border-[#B8430A] bg-[#B8430A] p-0 text-white disabled:opacity-55"
          >
            <SendIcon className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setRecordOpen(true)}
            aria-label="Hold to talk"
            className="flex h-[52px] w-[52px] flex-none cursor-pointer items-center justify-center rounded-full border border-[#B8430A] bg-[#B8430A] p-0 text-white"
          >
            <MicIcon className="h-5 w-5" />
          </button>
        )}
      </form>

      <RecordModal
        open={recordOpen}
        onClose={() => setRecordOpen(false)}
        defaultDeliveryMode="now"
        replyTo={{ postId: "", circleId, text: null }}
      />
    </div>
  );
}
