"use client";

import Link from "next/link";
import { type ChangeEvent, type FormEvent, useCallback, useEffect, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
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

  // Composer states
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
    <div className="flex min-h-[calc(100dvh-5rem)] flex-col gap-3 pb-24">
      {/* Header matching div-5.png & div-6.png */}
      <header className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/people"
            aria-label={t.back}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-xl font-bold text-ink shadow-sm"
          >
            ‹
          </Link>
          <div className="min-w-0">
            <h1 className="truncate font-heading text-3xl leading-tight text-plum">
              {circleName}
            </h1>
            {circleType === "direct" ? (
              <p className="truncate text-xs font-semibold text-ink">
                {languageLabel(otherMember?.language, lang)}
              </p>
            ) : (
              <button
                type="button"
                onClick={() => setMembersOpen((o) => !o)}
                className="text-xs font-semibold text-ink underline decoration-ink/30 underline-offset-2"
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
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-plum text-lg text-white shadow-sm"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
              <path d="M6.6 10.8a15.3 15.3 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.24 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1.02l-2.22 2.21Z" />
            </svg>
          </a>
        ) : null}
      </header>

      {/* Group members drawer */}
      {membersOpen && circleType !== "direct" ? (
        <div className="pitaara-card space-y-3 rounded-3xl p-4 text-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-ink">{t.membersTitle}</h2>
            <button
              type="button"
              onClick={() => void copyInvite()}
              className="rounded-full bg-primary-soft px-3 py-1 text-xs font-bold text-plum"
            >
              {copied ? t.copied : t.copyInvite}
            </button>
          </div>
          <ul className="space-y-1.5">
            {members.map((m) => (
              <li key={m.user_id} className="flex items-center justify-between">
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
              className="h-10 flex-1 rounded-xl border border-line-strong bg-white px-3 text-sm"
            />
            <button
              type="submit"
              className="rounded-xl bg-plum px-3 text-xs font-bold text-white"
            >
              Add
            </button>
          </form>
          {inviteStatus ? <p className="text-xs font-semibold text-green">{inviteStatus}</p> : null}
        </div>
      ) : null}

      {/* Marigold Pitaara banner for group chats (div-5.png) */}
      {circleType !== "direct" ? (
        <Link
          href={`/recap?circle_id=${circleId}`}
          className="flex items-center justify-between rounded-2xl bg-marigold px-4 py-3 text-sm font-bold text-ink shadow-sm"
        >
          <span>
            {t.pitaaraTitle} {t.opensLabel(formatRecapShort(recapDay, recapTime)).toLowerCase()} ·{" "}
            {waitingCount} inside ›
          </span>
        </Link>
      ) : null}

      {error ? <Message tone="error">{error}</Message> : null}

      {/* Bubbles */}
      {loading ? (
        <p className="py-12 text-center text-sm font-bold text-muted">{t.loading}</p>
      ) : posts.length === 0 ? (
        <div className="pitaara-card rounded-3xl p-6 text-center text-sm text-muted">
          {t.noChatsYet}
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
                  className={`max-w-[85%] space-y-2 rounded-3xl p-3.5 shadow-sm ${
                    post.is_mine
                      ? "bg-bubble-you text-ink"
                      : "bg-white text-ink"
                  }`}
                >
                  <p className="text-xs font-bold text-green">
                    {post.is_mine ? "You" : post.sender?.name ?? "Member"}
                    {post.status === "draft" ? " · Draft" : ""}
                    {post.delivery === "recap" ? " · Pitaara" : ""}
                  </p>

                  {post.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={post.photo_url}
                      alt={post.original_text || "Shared photo"}
                      className="max-h-56 w-full rounded-2xl object-cover"
                    />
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
                      <p className="whitespace-pre-wrap text-sm font-medium leading-relaxed text-ink">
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

      {/* Direct chat quick-actions row matching div-6.png */}
      {circleType === "direct" ? (
        <div className="grid grid-cols-3 gap-2 pt-2">
          <button
            type="button"
            disabled={!latestOtherPost || translatingId === latestOtherPost?.id}
            onClick={() => latestOtherPost && void handleTranslate(latestOtherPost)}
            className="flex min-h-[48px] items-center justify-center rounded-full border-2 border-plum bg-white px-2 text-center text-xs font-bold leading-tight text-plum disabled:opacity-45"
          >
            {latestOtherPost && translatingId === latestOtherPost.id
              ? t.translating
              : latestOtherPost &&
                translations[latestOtherPost.id] &&
                !showOriginal[latestOtherPost.id]
              ? t.seeOriginal
              : t.inMyLanguage}
          </button>
          <button
            type="button"
            onClick={() => setSlowMode((s) => !s)}
            className={`flex min-h-[48px] items-center justify-center rounded-full border-2 border-plum px-2 text-xs font-bold transition ${
              slowMode ? "bg-primary-soft text-plum" : "bg-white text-plum"
            }`}
          >
            {slowMode ? t.normalSpeed : t.slower}
          </button>
          {directTelHref ? (
            <a
              href={directTelHref}
              className="flex min-h-[48px] items-center justify-center rounded-full bg-plum px-2 text-center text-xs font-bold leading-tight text-white shadow-sm"
            >
              {t.call} {circleName}
            </a>
          ) : (
            <span className="flex min-h-[48px] items-center justify-center rounded-full bg-plum/30 px-2 text-center text-[11px] font-bold text-white">
              {t.noPhone}
            </span>
          )}
        </div>
      ) : null}

      {/* Inline text composer */}
      {typeOpen ? (
        <form
          onSubmit={handleSendText}
          className="fixed right-0 bottom-[78px] left-0 z-30 mx-auto flex max-w-[390px] items-center gap-2 bg-cream/95 px-3 py-2.5 shadow-md"
        >
          <input
            type="text"
            autoFocus
            value={textBody}
            onChange={(e) => setTextBody(e.target.value)}
            placeholder={t.sendTextPlaceholder}
            className="h-11 flex-1 rounded-full border-2 border-plum bg-white px-4 text-sm text-ink"
          />
          <button
            type="submit"
            disabled={sending || !textBody.trim()}
            className="h-11 rounded-full bg-plum px-5 text-sm font-bold text-white disabled:opacity-50"
          >
            {t.send}
          </button>
        </form>
      ) : null}

      {/* Fixed bottom action bar matching div-5.png & div-6.png */}
      <div className="fixed right-0 bottom-0 left-0 z-20 mx-auto max-w-[390px] bg-nav-bg px-3 pt-2.5 pb-[calc(env(safe-area-inset-bottom)+0.7rem)] shadow-[0_-4px_16px_rgba(43,26,31,0.08)]">
        <div className="grid grid-cols-[auto_1fr_1.2fr] items-center gap-2">
          <label className="flex min-h-[48px] cursor-pointer items-center justify-center rounded-full border-2 border-plum bg-white px-4 text-sm font-bold text-plum">
            {t.photo}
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
            className="flex min-h-[48px] items-center justify-center rounded-full border-2 border-plum bg-white px-4 text-sm font-bold text-plum"
          >
            {t.type}
          </button>
          <button
            type="button"
            onClick={() => setRecordOpen(true)}
            className="flex min-h-[48px] items-center justify-center rounded-full bg-plum px-4 text-sm font-bold text-white shadow-sm active:scale-[0.98]"
          >
            {t.holdToTalk}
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
