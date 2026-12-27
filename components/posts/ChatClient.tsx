"use client";

import Link from "next/link";
import { type ChangeEvent, type FormEvent, useCallback, useEffect, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  CopyIcon,
  GaugeIcon,
  GlobeIcon,
  ImageIcon,
  MessageIcon,
  MicIcon,
  PhoneIcon,
  SendIcon,
  UsersIcon,
} from "@/components/Icons";
import { Message } from "@/components/Message";
import { useI18n } from "@/components/I18nProvider";
import { RecordModal } from "@/components/record/RecordModal";
import { formatRecapShort, languageLabel, sanitizeTelHref } from "@/lib/format";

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
  audio_url: string | null;
  photo_url: string | null;
  is_mine: boolean;
  saved_by_me?: boolean;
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
}

export function ChatClient({
  circleId,
  circleName,
  circleType,
  inviteCode,
  recapDay,
  recapTime,
  members,
  myUserId,
}: {
  circleId: string;
  circleName: string;
  circleType: "direct" | "family" | "friends";
  inviteCode: string;
  recapDay: string;
  recapTime: string;
  members: ChatMember[];
  myUserId: string;
}) {
  const { t, lang } = useI18n();
  const [posts, setPosts] = useState<ChatPost[]>([]);
  const [waitingCount, setWaitingCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [translations, setTranslations] = useState<Record<string, TranslationCache>>({});
  const [showOriginal, setShowOriginal] = useState<Record<string, boolean>>({});
  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const [slowMode, setSlowMode] = useState(false);

  const [typeOpen, setTypeOpen] = useState(false);
  const [textBody, setTextBody] = useState("");
  const [sending, setSending] = useState(false);
  const [recordOpen, setRecordOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [inviteUsername, setInviteUsername] = useState("");
  const [inviteStatus, setInviteStatus] = useState<string | null>(null);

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
        fetch(`/api/recap?circle_id=${encodeURIComponent(circleId)}`),
      ]);
      const postsData = (await postsRes.json()) as {
        posts?: ChatPost[];
        error?: string;
      };
      if (!postsRes.ok) {
        setError(postsData.error ?? t.errorGeneric);
        return;
      }
      setPosts(postsData.posts ?? []);
      if (recapRes.ok) {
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
  }, [circleId, t.errorGeneric]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch(`/api/posts?circle_id=${encodeURIComponent(circleId)}&order=asc`),
      fetch(`/api/recap?circle_id=${encodeURIComponent(circleId)}`),
    ])
      .then(async ([postsRes, recapRes]) => {
        const postsData = (await postsRes.json()) as {
          posts?: ChatPost[];
          error?: string;
        };
        if (cancelled) return;
        if (!postsRes.ok) {
          setError(postsData.error ?? t.errorGeneric);
          return;
        }
        setPosts(postsData.posts ?? []);
        if (recapRes.ok) {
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
  }, [circleId, t.errorGeneric]);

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
        error?: string;
      };
      if (res.ok && data.translation) {
        setTranslations((prev) => ({ ...prev, [post.id]: data.translation! }));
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
      setTypeOpen(false);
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

      const createRes = await fetch("/api/posts", {
        method: "POST",
        body: formData,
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
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setInviteStatus(url);
    }
  }

  const latestOtherPost = [...posts].reverse().find((p) => !p.is_mine) ?? null;

  return (
    <div className="flex min-h-[calc(100dvh-5rem)] flex-col gap-3.5 pb-28">
      {/* Sticky Frosted Header */}
      <header className="pitaara-glass sticky top-3 z-20 flex items-center justify-between gap-2.5 rounded-[24px] px-2.5 py-2 shadow-[0_8px_24px_-12px_rgba(34,20,26,0.16)]">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href="/people"
            aria-label={t.back}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-ink shadow-xs transition hover:text-plum active:scale-95"
          >
            <ChevronLeftIcon className="h-5 w-5" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate font-title text-[1.15rem] font-extrabold leading-tight tracking-[-0.02em] text-ink">
              {circleName}
            </h1>
            {circleType === "direct" ? (
              <p className="truncate text-[11.5px] font-semibold text-muted">
                {languageLabel(otherMember?.language, lang)}
              </p>
            ) : (
              <button
                type="button"
                onClick={() => setMembersOpen((o) => !o)}
                className="inline-flex cursor-pointer items-center gap-1 text-[11.5px] font-semibold text-plum hover:underline"
              >
                <UsersIcon className="h-3 w-3" />
                <span>{t.tapForMembers(members.length)}</span>
              </button>
            )}
          </div>
        </div>

        {circleType === "direct" && directTelHref ? (
          <a
            href={directTelHref}
            aria-label={`${t.call} ${circleName}`}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-plum text-white shadow-xs transition hover:bg-plum-hover active:scale-95"
          >
            <PhoneIcon className="h-4 w-4" />
          </a>
        ) : null}
      </header>

      {/* Group members drawer */}
      {membersOpen && circleType !== "direct" ? (
        <div className="pitaara-card animate-pitaara-fade-up space-y-3 rounded-[26px] p-4 text-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-title font-bold text-ink">{t.membersTitle}</h2>
            <button
              type="button"
              onClick={() => void copyInvite()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1.5 text-xs font-bold text-plum transition hover:bg-[#F3D5E4]"
            >
              <CopyIcon className="h-3.5 w-3.5" />
              <span>{copied ? t.copied : t.copyInvite}</span>
            </button>
          </div>
          <ul className="divide-y divide-line">
            {members.map((m) => (
              <li key={m.user_id} className="flex items-center justify-between py-2">
                <span className="font-semibold text-ink">{m.name}</span>
                <span className="text-xs font-medium text-muted">@{m.username}</span>
              </li>
            ))}
          </ul>
          <form onSubmit={handleInviteByUsername} className="flex gap-2 pt-1">
            <input
              type="text"
              value={inviteUsername}
              onChange={(e) => setInviteUsername(e.target.value.toLowerCase())}
              placeholder={t.inviteByUsername}
              className="pitaara-input h-10 flex-1 rounded-xl px-3 text-sm"
            />
            <button
              type="submit"
              className="cursor-pointer rounded-xl bg-plum px-4 text-xs font-bold text-white shadow-xs"
            >
              Add
            </button>
          </form>
          {inviteStatus ? <p className="text-xs font-bold text-green">{inviteStatus}</p> : null}
        </div>
      ) : null}

      {/* Weekly Pitaara Banner */}
      {circleType !== "direct" ? (
        <Link
          href={`/recap?circle_id=${circleId}`}
          className="pitaara-hero-box flex items-center justify-between gap-3 rounded-[22px] px-4 py-3 text-[#2E1A00] transition hover:-translate-y-0.5 active:scale-[0.985]"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/75 text-plum">
              <ClockIcon className="h-4 w-4" />
            </span>
            <p className="truncate text-[13px] font-bold">
              {t.pitaaraTitle} {t.opensLabel(formatRecapShort(recapDay, recapTime)).toLowerCase()} ·{" "}
              {waitingCount} inside
            </p>
          </div>
          <ChevronRightIcon className="h-4 w-4 shrink-0" />
        </Link>
      ) : null}

      {error ? <Message tone="error">{error}</Message> : null}

      {/* Chat Thread */}
      {loading ? (
        <p className="py-12 text-center text-sm font-semibold text-muted">{t.loading}</p>
      ) : posts.length === 0 ? (
        <div className="pitaara-card flex flex-col items-center gap-2 rounded-[26px] px-5 py-10 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-plum">
            <MicIcon className="h-6 w-6" />
          </span>
          <p className="max-w-[260px] text-sm font-medium text-muted">
            {t.noChatsYet}
          </p>
        </div>
      ) : (
        <div className="space-y-3 pt-1">
          {posts.map((post) => {
            const tr = translations[post.id];
            const showOrig = Boolean(showOriginal[post.id]);
            const displayText = tr && !showOrig ? tr.text : post.original_text;
            const displayAudio =
              tr && !showOrig && tr.audio_url ? tr.audio_url : post.audio_url;

            return (
              <div
                key={post.id}
                className={`flex flex-col ${post.is_mine ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[85%] space-y-2 rounded-[24px] p-3.5 shadow-[0_4px_14px_-6px_rgba(34,20,26,0.12)] ${
                    post.is_mine
                      ? "rounded-br-md border border-[#EDCA77]/50 bg-gradient-to-br from-[#FFF0C2] to-[#FCE29E] text-ink"
                      : "rounded-bl-md border border-line bg-white text-ink"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-bold">
                    <span className={post.is_mine ? "text-[#6E4500]" : "text-plum"}>
                      {post.is_mine ? "You" : post.sender?.name ?? "Member"}
                    </span>
                    {post.status === "draft" ? (
                      <span className="rounded-full bg-white/75 px-2 py-0.5 text-[10px] text-muted">
                        Draft
                      </span>
                    ) : null}
                    {post.delivery === "recap" ? (
                      <span className="rounded-full bg-plum/10 px-2 py-0.5 text-[10px] text-plum">
                        Pitaara
                      </span>
                    ) : null}
                  </div>

                  {post.photo_url ? (
                    <div className="pitaara-polaroid rounded-2xl">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={post.photo_url}
                        alt={post.original_text || "Shared photo"}
                        className="max-h-56 w-full rounded-xl object-cover"
                      />
                    </div>
                  ) : null}

                  <div className="flex items-center gap-2.5">
                    {displayAudio ? (
                      <AudioPlayer
                        src={displayAudio}
                        variant="iconOnly"
                        playbackRate={slowMode ? 0.75 : 1}
                      />
                    ) : null}
                    {displayText ? (
                      <p className="whitespace-pre-wrap text-[14.5px] font-medium leading-relaxed text-ink">
                        {displayText}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Direct chat helper chips */}
      {circleType === "direct" ? (
        <div className="flex flex-wrap items-center gap-2 pt-2">
          <button
            type="button"
            disabled={!latestOtherPost || translatingId === latestOtherPost?.id}
            onClick={() => latestOtherPost && void handleTranslate(latestOtherPost)}
            className="inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-line-strong bg-white px-3 text-xs font-bold text-plum shadow-xs transition hover:border-plum/40 hover:bg-primary-soft disabled:opacity-45"
          >
            <GlobeIcon className="h-3.5 w-3.5" />
            <span>
              {latestOtherPost && translatingId === latestOtherPost.id
                ? t.translating
                : latestOtherPost &&
                  translations[latestOtherPost.id] &&
                  !showOriginal[latestOtherPost.id]
                ? t.seeOriginal
                : t.inMyLanguage}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSlowMode((s) => !s)}
            className={`inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-full border px-3.5 text-xs font-bold shadow-xs transition ${
              slowMode
                ? "border-plum/40 bg-primary-soft text-plum"
                : "border-line-strong bg-white text-ink hover:border-plum/30"
            }`}
          >
            <GaugeIcon className="h-3.5 w-3.5" />
            <span>{slowMode ? t.normalSpeed : t.slower}</span>
          </button>
          {directTelHref ? (
            <a
              href={directTelHref}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-plum px-3.5 text-xs font-bold text-white shadow-xs transition hover:bg-plum-hover"
            >
              <PhoneIcon className="h-3.5 w-3.5" />
              <span>{t.call}</span>
            </a>
          ) : null}
        </div>
      ) : null}

      {/* Inline text composer tray */}
      {typeOpen ? (
        <form
          onSubmit={handleSendText}
          className="pitaara-glass fixed right-0 bottom-[88px] left-0 z-30 mx-auto flex max-w-[430px] items-center gap-2 rounded-t-[26px] px-4 py-3 shadow-[0_-10px_30px_-10px_rgba(34,20,26,0.16)]"
        >
          <input
            type="text"
            autoFocus
            value={textBody}
            onChange={(e) => setTextBody(e.target.value)}
            placeholder={t.sendTextPlaceholder}
            className="pitaara-input h-11 flex-1 rounded-full px-4 text-sm"
          />
          <button
            type="submit"
            disabled={sending || !textBody.trim()}
            aria-label={t.send}
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-plum text-white shadow-sm transition hover:bg-plum-hover active:scale-95 disabled:opacity-45"
          >
            <SendIcon className="h-4 w-4" />
          </button>
        </form>
      ) : null}

      {/* Floating Glass Action Bar */}
      <div className="pointer-events-none fixed right-0 bottom-0 left-0 z-20 mx-auto max-w-[430px] px-3.5 pb-[calc(env(safe-area-inset-bottom)+0.85rem)]">
        <div className="pitaara-glass pointer-events-auto grid grid-cols-[auto_auto_1fr] items-center gap-2 rounded-[26px] p-2 shadow-[0_14px_38px_-10px_rgba(34,20,26,0.22)]">
          <label
            aria-label={t.photo}
            className="flex h-12 cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-line-strong bg-white px-3.5 text-xs font-bold text-ink shadow-xs transition hover:border-plum/30 hover:text-plum active:scale-95"
          >
            <ImageIcon className="h-4 w-4" />
            <span className="hidden xs:inline">{t.photo}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={(e) => void handlePhotoPick(e)}
              className="sr-only"
            />
          </label>
          <button
            type="button"
            onClick={() => setTypeOpen((o) => !o)}
            className={`flex h-12 cursor-pointer items-center justify-center gap-1.5 rounded-2xl border px-3.5 text-xs font-bold shadow-xs transition active:scale-95 ${
              typeOpen
                ? "border-plum/40 bg-primary-soft text-plum"
                : "border-line-strong bg-white text-ink hover:border-plum/30 hover:text-plum"
            }`}
          >
            <MessageIcon className="h-4 w-4" />
            <span>{t.type}</span>
          </button>
          <button
            type="button"
            onClick={() => setRecordOpen(true)}
            className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#E5205A] to-[#9B1D56] px-4 text-sm font-bold text-white shadow-[0_8px_20px_-6px_rgba(155,29,86,0.55)] transition hover:brightness-105 active:scale-[0.975]"
          >
            <MicIcon className="h-4 w-4 stroke-[2.2]" />
            <span>{t.holdToTalk}</span>
          </button>
        </div>
      </div>

      <RecordModal
        open={recordOpen}
        onClose={() => setRecordOpen(false)}
        defaultDeliveryMode="now"
        replyTo={{ postId: "", circleId, text: null }}
      />
    </div>
  );
}
