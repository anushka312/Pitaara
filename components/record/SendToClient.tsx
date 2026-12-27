"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { BigButton } from "@/components/BigButton";
import {
  CheckIcon,
  ChevronLeftIcon,
  GiftBoxIcon,
  SearchIcon,
  SendIcon,
} from "@/components/Icons";
import { Message } from "@/components/Message";
import { AvatarCircle } from "@/components/PitaaraArt";
import { useI18n } from "@/components/I18nProvider";
import { languageLabel } from "@/lib/format";
import {
  clearPendingDraft,
  dataUrlToFile,
  loadPendingDraft,
  type PendingMomentDraft,
} from "@/lib/recorder";

interface CircleMemberItem {
  user_id: string;
  username: string;
  name: string;
  language?: string;
  photo_url?: string | null;
  status: "invited" | "joined";
}

interface CircleItem {
  id: string;
  name: string | null;
  type: "direct" | "family" | "friends";
  my_status: "invited" | "joined";
  members: CircleMemberItem[];
}

export function SendToClient({
  myUserId,
  initialMode = "now",
}: {
  myUserId: string;
  initialMode?: "now" | "recap";
}) {
  const router = useRouter();
  const { t, lang } = useI18n();
  const [draft, setDraft] = useState<PendingMomentDraft | null>(null);
  const [circles, setCircles] = useState<CircleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [delivery, setDelivery] = useState<"now" | "recap">(initialMode);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const saved = loadPendingDraft();
      setDraft(saved);
      if (saved?.deliveryMode) {
        setDelivery(saved.deliveryMode);
      }
      if (saved?.replyToCircleId) {
        setSelectedIds([saved.replyToCircleId]);
      }
    });

    async function load() {
      try {
        const res = await fetch("/api/circles");
        const data = (await res.json()) as { circles?: CircleItem[]; error?: string };
        if (cancelled) return;
        if (!res.ok) {
          setError(data.error ?? t.errorGeneric);
          return;
        }
        setCircles((data.circles ?? []).filter((c) => c.my_status === "joined"));
      } catch {
        if (!cancelled) setError(t.errorGeneric);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [t.errorGeneric]);

  const directCircles = useMemo(() => {
    return circles
      .filter((c) => c.type === "direct")
      .map((c) => {
        const other = c.members.find((m) => m.user_id !== myUserId) ?? c.members[0];
        return {
          id: c.id,
          label: other?.name ?? "Direct chat",
          sublabel: languageLabel(other?.language, lang),
          photoUrl: other?.photo_url ?? null,
        };
      });
  }, [circles, myUserId, lang]);

  const groupCircles = useMemo(() => {
    return circles
      .filter((c) => c.type !== "direct")
      .map((c) => ({
        id: c.id,
        label: c.name || c.type,
        sublabel: `${c.members.length} ${c.members.length === 1 ? "person" : "people"}`,
        photoUrl: null,
      }));
  }, [circles]);

  const query = search.trim().toLowerCase();
  const filteredFriends = directCircles.filter(
    (f) => !query || f.label.toLowerCase().includes(query)
  );
  const filteredGroups = groupCircles.filter(
    (g) => !query || g.label.toLowerCase().includes(query)
  );

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  const selectedLabel = useMemo(() => {
    if (selectedIds.length === 0) return "";
    if (selectedIds.length === 1) {
      const match = [...directCircles, ...groupCircles].find(
        (c) => c.id === selectedIds[0]
      );
      return match?.label ?? "";
    }
    return `${selectedIds.length}`;
  }, [selectedIds, directCircles, groupCircles]);

  async function handleSend() {
    if (!draft) {
      setError(t.noDraftError);
      return;
    }
    if (selectedIds.length === 0) {
      setError("Please pick at least one friend or group.");
      return;
    }

    setError(null);
    setSending(true);

    try {
      const audioFile = draft.audioDataUrl
        ? dataUrlToFile(
            draft.audioDataUrl,
            draft.audioFilename || "moment.webm"
          )
        : null;
      const photoFile = draft.photoDataUrl
        ? dataUrlToFile(
            draft.photoDataUrl,
            draft.photoFilename || "photo.jpg"
          )
        : null;

      for (const circleId of selectedIds) {
        const formData = new FormData();
        formData.append("circle_id", circleId);
        formData.append("kind", audioFile ? "voice" : "text");
        formData.append("delivery", delivery);
        if (draft.transcript.trim()) {
          formData.append("original_text", draft.transcript.trim());
        }
        if (draft.detectedLanguage) {
          formData.append("original_language", draft.detectedLanguage);
        }
        if (draft.replyToPostId && draft.replyToCircleId === circleId) {
          formData.append("reply_to", draft.replyToPostId);
        }
        if (audioFile) formData.append("file", audioFile);
        if (photoFile) formData.append("photo", photoFile);

        const createRes = await fetch("/api/posts", {
          method: "POST",
          body: formData,
        });
        const createData = (await createRes.json()) as {
          post?: { id: string };
          error?: string;
        };
        if (!createRes.ok || !createData.post) {
          throw new Error(createData.error ?? t.errorGeneric);
        }

        const shareRes = await fetch(`/api/posts/${createData.post.id}/share`, {
          method: "POST",
        });
        if (!shareRes.ok) {
          const shareData = (await shareRes.json()) as { error?: string };
          throw new Error(shareData.error ?? t.errorGeneric);
        }
      }

      clearPendingDraft();
      if (delivery === "recap") {
        router.push(
          selectedIds.length === 1
            ? `/recap?circle_id=${selectedIds[0]}`
            : "/recap"
        );
      } else if (selectedIds.length === 1) {
        router.push(`/chat/${selectedIds[0]}`);
      } else {
        router.push("/home");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errorGeneric);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex min-h-[calc(100dvh-5rem)] flex-col justify-between gap-5 animate-pitaara-fade-up">
      <div className="space-y-4">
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
            <h1 className="font-title text-[1.65rem] font-extrabold leading-tight tracking-[-0.03em] text-ink">
              {t.sendToTitle}
            </h1>
            <p className="text-xs font-medium text-muted">{t.sendToSubtitle}</p>
          </div>
        </div>

        {/* Sliding Delivery Toggle */}
        <div className="relative grid grid-cols-2 rounded-2xl bg-surface-muted p-1 shadow-[inset_0_1px_2px_rgba(34,20,26,0.06)]">
          <span
            aria-hidden="true"
            className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-[14px] shadow-xs transition-all duration-250 ease-out ${
              delivery === "recap"
                ? "translate-x-full bg-gradient-to-b from-[#FFD269] to-[#F5AA22]"
                : "translate-x-0 bg-gradient-to-b from-[#AE2261] to-[#8C184C]"
            }`}
          />
          <button
            type="button"
            onClick={() => setDelivery("now")}
            className={`relative z-10 inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-[14px] px-2 text-xs font-bold transition-colors ${
              delivery === "now" ? "text-white" : "text-muted hover:text-ink"
            }`}
          >
            <SendIcon className="h-3.5 w-3.5" />
            <span>{t.sendNowOption}</span>
          </button>
          <button
            type="button"
            onClick={() => setDelivery("recap")}
            className={`relative z-10 inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-[14px] px-2 text-xs font-bold transition-colors ${
              delivery === "recap" ? "text-[#3E2400]" : "text-muted hover:text-ink"
            }`}
          >
            <GiftBoxIcon className="h-3.5 w-3.5" />
            <span>{t.putInPitaara}</span>
          </button>
        </div>

        {/* Search input */}
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-subtle" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="pitaara-input h-12 w-full rounded-2xl pr-4 pl-11 text-[14.5px]"
          />
        </div>

        {error ? <Message tone="error">{error}</Message> : null}

        {loading ? (
          <p className="py-10 text-center text-sm font-semibold text-muted">{t.loading}</p>
        ) : circles.length === 0 ? (
          <div className="pitaara-card space-y-3 rounded-[26px] p-6 text-center">
            <p className="text-sm font-medium text-muted">{t.noFriendsYet}</p>
            <Link
              href="/people"
              className="inline-flex min-h-[46px] items-center justify-center rounded-2xl bg-plum px-5 text-sm font-bold text-white"
            >
              {t.peopleTitle}
            </Link>
          </div>
        ) : filteredFriends.length === 0 && filteredGroups.length === 0 ? (
          <p className="py-8 text-center text-sm font-medium text-muted">{t.noMatches}</p>
        ) : (
          <div className="space-y-5">
            {filteredFriends.length > 0 ? (
              <section className="space-y-2.5">
                <h2 className="px-0.5 text-xs font-extrabold uppercase tracking-[0.1em] text-muted">
                  {t.friends}
                </h2>
                {filteredFriends.map((friend) => {
                  const checked = selectedIds.includes(friend.id);
                  return (
                    <button
                      key={friend.id}
                      type="button"
                      onClick={() => toggleSelect(friend.id)}
                      className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-[24px] border px-4 py-3 text-left transition-all active:scale-[0.985] ${
                        checked
                          ? "border-plum/40 bg-primary-soft/65 shadow-xs"
                          : "pitaara-card-interactive"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <AvatarCircle name={friend.label} photoUrl={friend.photoUrl} />
                        <div className="min-w-0">
                          <p className="truncate font-title text-[15.5px] font-bold text-ink">
                            {friend.label}
                          </p>
                          <p className="truncate text-xs font-medium text-muted">
                            {friend.sublabel}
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
              </section>
            ) : null}

            {filteredGroups.length > 0 ? (
              <section className="space-y-2.5">
                <h2 className="px-0.5 text-xs font-extrabold uppercase tracking-[0.1em] text-muted">
                  {t.groups}
                </h2>
                {filteredGroups.map((group) => {
                  const checked = selectedIds.includes(group.id);
                  return (
                    <button
                      key={group.id}
                      type="button"
                      onClick={() => toggleSelect(group.id)}
                      className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-[24px] border px-4 py-3 text-left transition-all active:scale-[0.985] ${
                        checked
                          ? "border-plum/40 bg-primary-soft/65 shadow-xs"
                          : "pitaara-card-interactive"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <AvatarCircle name={group.label} />
                        <div className="min-w-0">
                          <p className="truncate font-title text-[15.5px] font-bold text-ink">
                            {group.label}
                          </p>
                          <p className="truncate text-xs font-medium text-muted">
                            {group.sublabel}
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
              </section>
            ) : null}
          </div>
        )}
      </div>

      <div className="pt-2">
        <BigButton
          variant={delivery === "recap" ? "amber" : "primary"}
          disabled={sending || selectedIds.length === 0 || !draft}
          onClick={handleSend}
        >
          {delivery === "recap" ? (
            <GiftBoxIcon className="h-4 w-4" />
          ) : (
            <SendIcon className="h-4 w-4" />
          )}
          <span>{sending ? t.sending : t.sendBtn(selectedLabel)}</span>
        </BigButton>
      </div>
    </div>
  );
}
