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
      const postsData = (await postsRes.json()) as { posts?: ChatPost[]; error?: string };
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
        const postsData = (await postsRes.json()) as { posts?: ChatPost[]; error?: string };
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
      const data = (await res.json()) as { translation?: TranslationCache; error?: string };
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
      const createData = (await createRes.json()) as { post?: { id: string }; error?: string };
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

      const createRes = await fetch("/api/posts", { method: "POST", body: formData });
      const createData = (await createRes.json()) as { post?: { id: string }; error?: string };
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
      body: JSON.stringify({ circle_id: circleId, username: inviteUsername.trim().toLowerCase() }),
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
    <div className="flex min-h-[calc(100dvh-5rem)] flex-col gap-4 pb-24">
      {/* Flat Sticky Header */}
      <header className="sticky top-0 z-20 -mx-5 flex items-center justify-between gap-2.5 border-b border-line bg-bg px-5 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/people"
            aria-label={t.back}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink hover:border-line-strong"
          >
            <ChevronLeftIcon className="h-5 w-5" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate font-title text-[19px] font-bold leading-tight tracking-[-0.02em] text-ink">
              {circleName}
            </h1>
            {circleType === "direct" ? (
              <p className="truncate text-xs text-muted">
                {languageLabel(otherMember?.language, lang)}
              </p>
            ) : (
              <button
                type="button"
                onClick={() => setMembersOpen((o) => !o)}
                className="cursor-pointer text-xs font-medium text-plum hover:underline"
              >
                {t.tapForMembers(members.length)}
              </button>
            )}
          </div>
        </div>

        {circleType === "direct" && directTelHref ? (
          <a
            href={directTelHref}
            aria-label={`${t.call} ${circleName}`}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-green-soft text-green hover:opacity-85"
          >
            <PhoneIcon className="h-4 w-4" />
          </a>
        ) : null}
      </header>

      {membersOpen && circleType !== "direct" ? (
        <div className="pitaara-card space-y-3 p-4 text-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-title font-bold text-ink">{t.membersTitle}</h2>
            <button
              type="button"
              onClick={() => void copyInvite()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-[12px] bg-plum-soft px-3 py-1.5 text-xs font-bold text-plum"
            >
              <CopyIcon className="h-3.5 w-3.5" />
              <span>{copied ? t.copied : t.copyInvite}</span>
            </button>
          </div>
          <ul className="divide-y divide-line">
            {members.map((m) => (
              <li key={m.user_id} className="flex items-center justify-between py-2">
                <span className="font-semibold text-ink">{m.name}</span>
                <span className="text-xs text-muted">@{m.username}</span>
              </li>
            ))}
          </ul>
          <form onSubmit={handleInviteByUsername} className="flex gap-2">
            <input
              type="text"
              value={inviteUsername}
              onChange={(e) => setInviteUsername(e.target.value.toLowerCase())}
              placeholder={t.inviteByUsername}
              className="pitaara-input h-10 flex-1 px-3 text-sm"
            />
            <button
              type="submit"
              className="cursor-pointer rounded-[12px] bg-plum px-4 text-xs font-bold text-white"
            >
              Add
            </button>
          </form>
          {inviteStatus ? <p className="text-xs font-bold text-green">{inviteStatus}</p> : null}
        </div>
      ) : null}

      {circleType !== "direct" ? (
        <Link
          href={`/recap?circle_id=${circleId}`}
          className="flex items-center justify-between gap-3 rounded-[16px] bg-marigold px-4 py-3 text-ink"
        >
          <span className="inline-flex items-center gap-2 text-[13px] font-bold">
            <ClockIcon className="h-4 w-4" />
            <span>
              {t.pitaaraTitle} {t.opensLabel(formatRecapShort(recapDay, recapTime)).toLowerCase()} ·{" "}
              {waitingCount} inside
            </span>
          </span>
          <ChevronRightIcon className="h-4 w-4 shrink-0" />
        </Link>
      ) : null}

      {error ? <Message tone="error">{error}</Message> : null}

      {loading ? (
        <p className="py-12 text-center text-sm text-muted">{t.loading}</p>
      ) : posts.length === 0 ? (
        <div className="pitaara-card px-5 py-10 text-center">
          <p className="text-sm text-muted">{t.noChatsYet}</p>
        </div>
      ) : (
        <div className="space-y-3">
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
                  className={`max-w-[85%] space-y-2 rounded-[20px] p-3.5 ${
                    post.is_mine
                      ? "bg-cream text-ink border border-[#E8E2A6]"
                      : "bg-surface text-ink border border-line"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-muted">
                    <span className={post.is_mine ? "text-ink" : "text-plum"}>
                      {post.is_mine ? "You" : post.sender?.name ?? "Member"}
                    </span>
                    {post.status === "draft" ? <span>· Draft</span> : null}
                    {post.delivery === "recap" ? <span>· Pitaara</span> : null}
                  </div>

                  {post.photo_url ? (
                    <div className="overflow-hidden rounded-[14px] bg-sand">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={post.photo_url}
                        alt={post.original_text || "Shared photo"}
                        className="max-h-56 w-full object-cover"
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
                      <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-ink">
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

      {circleType === "direct" ? (
        <div className="flex flex-wrap items-center gap-2 pt-2">
          <button
            type="button"
            disabled={!latestOtherPost || translatingId === latestOtherPost?.id}
            onClick={() => latestOtherPost && void handleTranslate(latestOtherPost)}
            className="inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[12px] border border-line-strong bg-surface px-3 text-xs font-bold text-plum disabled:opacity-45"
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
            className={`inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-[12px] border px-3.5 text-xs font-bold ${
              slowMode
                ? "border-plum bg-plum-soft text-plum"
                : "border-line-strong bg-surface text-ink"
            }`}
          >
            <GaugeIcon className="h-3.5 w-3.5" />
            <span>{slowMode ? t.normalSpeed : t.slower}</span>
          </button>
        </div>
      ) : null}

      {typeOpen ? (
        <form
          onSubmit={handleSendText}
          className="fixed right-0 bottom-[74px] left-0 z-30 mx-auto flex max-w-[390px] items-center gap-2 border-t border-line bg-surface px-4 py-3"
        >
          <input
            type="text"
            autoFocus
            value={textBody}
            onChange={(e) => setTextBody(e.target.value)}
            placeholder={t.sendTextPlaceholder}
            className="pitaara-input h-11 flex-1 px-4 text-sm"
          />
          <button
            type="submit"
            disabled={sending || !textBody.trim()}
            aria-label={t.send}
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[14px] bg-plum text-white disabled:opacity-45"
          >
            <SendIcon className="h-4 w-4" />
          </button>
        </form>
      ) : null}

      {/* Flat bottom composer bar */}
      <div className="fixed right-0 bottom-0 left-0 z-20 mx-auto max-w-[390px] border-t border-line bg-surface px-3.5 pt-2.5 pb-[calc(env(safe-area-inset-bottom)+0.6rem)]">
        <div className="grid grid-cols-[auto_auto_1fr] items-center gap-2">
          <label
            aria-label={t.photo}
            className="flex h-[50px] cursor-pointer items-center justify-center gap-1.5 rounded-[17px] border border-line-strong bg-bg px-3.5 text-xs font-bold text-ink hover:bg-surface-muted"
          >
            <ImageIcon className="h-4 w-4" />
            <span>{t.photo}</span>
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
            className={`flex h-[50px] cursor-pointer items-center justify-center gap-1.5 rounded-[17px] border px-3.5 text-xs font-bold ${
              typeOpen
                ? "border-plum bg-plum-soft text-plum"
                : "border-line-strong bg-bg text-ink hover:bg-surface-muted"
            }`}
          >
            <MessageIcon className="h-4 w-4" />
            <span>{t.type}</span>
          </button>
          <button
            type="button"
            onClick={() => setRecordOpen(true)}
            className="flex h-[50px] cursor-pointer items-center justify-center gap-2 rounded-[17px] bg-plum px-4 text-sm font-bold text-white hover:bg-plum-hover active:scale-[0.98]"
          >
            <MicIcon className="h-4 w-4" />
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
