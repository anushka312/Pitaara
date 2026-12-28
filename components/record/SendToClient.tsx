"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { ChevronLeftIcon } from "@/components/Icons";
import { Message } from "@/components/Message";
import { AvatarCircle, GroupAvatar } from "@/components/PitaaraArt";
import { SectionHeader } from "@/components/SectionHeader";
import { SegmentedToggle } from "@/components/SegmentedToggle";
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

/**
 * Exact SendTo screen from pitaara-ui_(1).html with native #B8430A accent checkboxes and SectionHeader bars.
 */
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
        members: c.members.map((m) => ({
          name: m.name,
          photo_url: m.photo_url ?? null,
        })),
      }));
  }, [circles]);

  const isRecapMode = delivery === "recap";

  const query = search.trim().toLowerCase();
  const filteredFriends = isRecapMode
    ? []
    : directCircles.filter(
        (f) => !query || f.label.toLowerCase().includes(query)
      );
  const filteredGroups = groupCircles.filter(
    (g) => !query || g.label.toLowerCase().includes(query)
  );

  function handleDeliveryChange(next: "now" | "recap") {
    setDelivery(next);
    setError(null);
    if (next === "recap") {
      const groupIdSet = new Set(groupCircles.map((g) => g.id));
      setSelectedIds((prev) => prev.filter((id) => groupIdSet.has(id)));
    }
  }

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
    return `${selectedIds.length} chats`;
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
        ? dataUrlToFile(draft.audioDataUrl, draft.audioFilename || "moment.webm")
        : null;
      const photoFile = draft.photoDataUrl
        ? dataUrlToFile(draft.photoDataUrl, draft.photoFilename || "photo.jpg")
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

        const createRes = await fetch("/api/posts", { method: "POST", body: formData });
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
          selectedIds.length === 1 ? `/recap?circle_id=${selectedIds[0]}` : "/recap"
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
    <div className="flex min-h-dvh flex-col">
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
          {t.sendToTitle}
        </h1>
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-[12px] pt-1 pb-3">
        <SegmentedToggle
          ariaLabel="Delivery mode"
          value={delivery}
          onChange={handleDeliveryChange}
          options={[
            { value: "now", label: t.sendNowOption },
            { value: "recap", label: t.putInPitaaraOption },
          ]}
        />

        <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[#1F1A1D]">
          {t.searchPlaceholder}
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder=""
            className="pitaara-input h-[50px] px-[14px]"
          />
        </label>

        {error ? <Message tone="error">{error}</Message> : null}

        {loading ? (
          <p className="py-10 text-center text-[14px] text-[#554D52]">{t.loading}</p>
        ) : isRecapMode && groupCircles.length === 0 ? (
          <div className="pitaara-card space-y-3 p-5 text-center">
            <p className="text-[14px] text-[#554D52]">{t.noGroupsYet}</p>
            <Link href="/people/create-group" className="block">
              <BigButton>{t.createGroup}</BigButton>
            </Link>
          </div>
        ) : circles.length === 0 ? (
          <div className="pitaara-card space-y-3 p-5 text-center">
            <p className="text-[14px] text-[#554D52]">{t.noFriendsYet}</p>
            <Link href="/people" className="block">
              <BigButton>{t.peopleTitle}</BigButton>
            </Link>
          </div>
        ) : filteredFriends.length === 0 && filteredGroups.length === 0 ? (
          <p className="py-8 text-center text-[14px] text-[#554D52]">{t.noMatches}</p>
        ) : (
          <div className="flex flex-col gap-[12px]">
            {filteredFriends.length > 0 ? (
              <>
                <SectionHeader title={t.peopleTitle} />
                <div className="pitaara-card overflow-hidden">
                  {filteredFriends.map((friend, idx) => {
                    const checked = selectedIds.includes(friend.id);
                    return (
                      <label
                        key={friend.id}
                        className={`flex min-h-[68px] cursor-pointer items-center gap-3 px-[14px] ${
                          idx > 0 ? "border-t border-[#F1E6D6]" : ""
                        }`}
                      >
                        <AvatarCircle name={friend.label} photoUrl={friend.photoUrl} />
                        <div className="min-w-0 flex-1 leading-[1.45]">
                          <div className="truncate font-semibold text-[#1F1A1D]">
                            {friend.label}
                          </div>
                          <div className="truncate text-[13px] text-[#554D52]">
                            {friend.sublabel}
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelect(friend.id)}
                          aria-label={friend.label}
                          className="h-[22px] w-[22px] shrink-0 accent-[#B8430A]"
                        />
                      </label>
                    );
                  })}
                </div>
              </>
            ) : null}

            {filteredGroups.length > 0 ? (
              <>
                <SectionHeader title={t.groups} />
                <div className="pitaara-card overflow-hidden">
                  {filteredGroups.map((group, idx) => {
                    const checked = selectedIds.includes(group.id);
                    return (
                      <label
                        key={group.id}
                        className={`flex min-h-[68px] cursor-pointer items-center gap-3 px-[14px] ${
                          idx > 0 ? "border-t border-[#F1E6D6]" : ""
                        }`}
                      >
                        <GroupAvatar name={group.label} members={group.members} />
                        <div className="min-w-0 flex-1 leading-[1.45]">
                          <div className="truncate font-semibold text-[#1F1A1D]">
                            {group.label}
                          </div>
                          <div className="truncate text-[13px] text-[#554D52]">
                            {group.sublabel}
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelect(group.id)}
                          aria-label={group.label}
                          className="h-[22px] w-[22px] shrink-0 accent-[#B8430A]"
                        />
                      </label>
                    );
                  })}
                </div>
              </>
            ) : null}
          </div>
        )}
      </main>

      <div className="flex flex-none flex-col gap-[10px] pt-3 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
        <BigButton
          variant="primary"
          disabled={sending || selectedIds.length === 0 || !draft}
          onClick={handleSend}
        >
          {sending
            ? "Sending…"
            : selectedLabel
            ? delivery === "recap"
              ? `Put in ${selectedLabel}`
              : `Send to ${selectedLabel}`
            : "Send"}
        </BigButton>
      </div>
    </div>
  );
}
