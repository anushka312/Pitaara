"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { BigButton } from "@/components/BigButton";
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
  const filteredFriends = directCircles.filter((f) =>
    !query || f.label.toLowerCase().includes(query)
  );
  const filteredGroups = groupCircles.filter((g) =>
    !query || g.label.toLowerCase().includes(query)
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
    <div className="flex min-h-[calc(100dvh-4rem)] flex-col justify-between gap-4">
      <div className="space-y-4">
        {/* Header matching div-8.png */}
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
            <h1 className="font-heading text-3xl leading-tight text-plum">
              {t.sendToTitle}
            </h1>
            <p className="text-sm font-semibold text-ink">{t.sendToSubtitle}</p>
          </div>
        </div>

        {/* Delivery toggle: Send right away vs Put in Pitaara */}
        <div className="grid grid-cols-2 gap-2 rounded-full bg-white p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setDelivery("now")}
            className={`min-h-[40px] rounded-full px-3 text-xs font-bold transition ${
              delivery === "now" ? "bg-plum text-white" : "text-plum"
            }`}
          >
            {t.sendNowOption}
          </button>
          <button
            type="button"
            onClick={() => setDelivery("recap")}
            className={`min-h-[40px] rounded-full px-3 text-xs font-bold transition ${
              delivery === "recap" ? "bg-marigold text-ink" : "text-ink"
            }`}
          >
            {t.putInPitaara}
          </button>
        </div>

        {/* Search bar */}
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t.searchPlaceholder}
          className="h-12 w-full rounded-full bg-white px-5 text-base text-ink shadow-sm placeholder:text-subtle"
        />

        {error ? <Message tone="error">{error}</Message> : null}

        {loading ? (
          <p className="py-10 text-center text-sm font-semibold text-muted">{t.loading}</p>
        ) : circles.length === 0 ? (
          <div className="pitaara-card space-y-3 rounded-3xl p-5 text-center">
            <p className="text-sm text-muted">{t.noFriendsYet}</p>
            <Link
              href="/people"
              className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-plum px-5 text-sm font-bold text-white"
            >
              {t.peopleTitle}
            </Link>
          </div>
        ) : filteredFriends.length === 0 && filteredGroups.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">{t.noMatches}</p>
        ) : (
          <div className="space-y-5">
            {filteredFriends.length > 0 ? (
              <section className="space-y-2.5">
                <h2 className="text-sm font-bold text-ink">{t.friends}</h2>
                {filteredFriends.map((friend) => {
                  const checked = selectedIds.includes(friend.id);
                  return (
                    <button
                      key={friend.id}
                      type="button"
                      onClick={() => toggleSelect(friend.id)}
                      className="pitaara-card flex w-full items-center justify-between gap-3 rounded-3xl px-4 py-3 text-left transition active:scale-[0.99]"
                    >
                      <div className="flex items-center gap-3">
                        <AvatarCircle name={friend.label} photoUrl={friend.photoUrl} />
                        <div>
                          <p className="text-base font-bold text-ink">{friend.label}</p>
                          <p className="text-xs font-medium text-muted">{friend.sublabel}</p>
                        </div>
                      </div>
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 transition ${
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
              </section>
            ) : null}

            {filteredGroups.length > 0 ? (
              <section className="space-y-2.5">
                <h2 className="text-sm font-bold text-ink">{t.groups}</h2>
                {filteredGroups.map((group) => {
                  const checked = selectedIds.includes(group.id);
                  return (
                    <button
                      key={group.id}
                      type="button"
                      onClick={() => toggleSelect(group.id)}
                      className="pitaara-card flex w-full items-center justify-between gap-3 rounded-3xl px-4 py-3 text-left transition active:scale-[0.99]"
                    >
                      <div className="flex items-center gap-3">
                        <AvatarCircle name={group.label} />
                        <div>
                          <p className="text-base font-bold text-ink">{group.label}</p>
                          <p className="text-xs font-medium text-muted">{group.sublabel}</p>
                        </div>
                      </div>
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 transition ${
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
              </section>
            ) : null}
          </div>
        )}
      </div>

      <div className="pt-2">
        <BigButton
          variant="primary"
          disabled={sending || selectedIds.length === 0 || !draft}
          onClick={handleSend}
        >
          {sending ? t.sending : t.sendBtn(selectedLabel)}
        </BigButton>
      </div>
    </div>
  );
}
