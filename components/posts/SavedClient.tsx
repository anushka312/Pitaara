"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { ChevronLeftIcon } from "@/components/Icons";
import { Message } from "@/components/Message";
import { AvatarCircle } from "@/components/PitaaraArt";
import { SegmentedToggle } from "@/components/SegmentedToggle";
import { useI18n } from "@/components/I18nProvider";
import { useProfileSheet } from "@/components/profile/ProfileProvider";
import { deriveShortTeaserTitle } from "@/lib/format";

interface SavedPost {
  id: string;
  circle_id: string;
  original_text: string | null;
  audio_url: string | null;
  photo_url: string | null;
  sender: { id: string; name: string; username: string } | null;
  circle: { id: string; name: string | null; type: string } | null;
  translation?: {
    text: string;
    audio_url: string | null;
    language?: string;
    speech_pace?: number;
    cached?: boolean;
  } | null;
}

/**
 * Saved moments screen with optional ?from=<userId> filter linked from the Profile sheet.
 */
export function SavedClient({
  senderFilterId = null,
}: {
  senderFilterId?: string | null;
}) {
  const { t } = useI18n();
  const { openProfile } = useProfileSheet();
  const [saves, setSaves] = useState<SavedPost[]>([]);
  const [filter, setFilter] = useState<"all" | "photos" | "voice">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/saves")
      .then(async (res) => {
        const data = (await res.json()) as { saves?: SavedPost[]; error?: string };
        if (cancelled) return;
        if (!res.ok) setError(data.error ?? t.errorGeneric);
        else setSaves(data.saves ?? []);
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
  }, [t.errorGeneric]);

  async function removeSave(postId: string) {
    const res = await fetch(`/api/saves?post_id=${encodeURIComponent(postId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setSaves((prev) => prev.filter((s) => s.id !== postId));
    }
  }

  const personFilteredSaves = useMemo(() => {
    if (!senderFilterId) return saves;
    return saves.filter((s) => s.sender?.id === senderFilterId);
  }, [saves, senderFilterId]);

  const filteredSenderName = senderFilterId
    ? personFilteredSaves[0]?.sender?.name ?? null
    : null;

  const photoSaves = useMemo(
    () => personFilteredSaves.filter((s) => Boolean(s.photo_url)),
    [personFilteredSaves]
  );
  const listSaves = useMemo(() => {
    if (filter === "photos") return photoSaves;
    if (filter === "voice") return personFilteredSaves.filter((s) => Boolean(s.audio_url));
    return personFilteredSaves;
  }, [filter, personFilteredSaves, photoSaves]);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-[72px] flex-none items-center gap-3">
        <Link
          href="/settings"
          aria-label="Back"
          className="flex h-[44px] w-[44px] flex-none items-center justify-center rounded-full border border-[#F1E6D6] bg-white text-[#1F1A1D]"
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </Link>
        <h1 className="m-0 flex-1 text-[18px] font-extrabold text-[#1F1A1D]">
          {t.savedTitle}
        </h1>
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-[14px] pt-1 pb-6">
        {senderFilterId ? (
          <div className="flex items-center justify-between rounded-[14px] border border-[#F1E6D6] bg-white px-3.5 py-2.5 text-[13px]">
            <span className="font-medium text-[#554D52]">
              {filteredSenderName ? `Saved from ${filteredSenderName}` : "Filtered by person"}
            </span>
            <Link href="/saved" className="font-bold text-[#B8430A]">
              Show all
            </Link>
          </div>
        ) : null}

        <SegmentedToggle
          ariaLabel="Filter saved moments"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: t.allFilter },
            { value: "photos", label: t.photosFilter },
            { value: "voice", label: t.voiceFilter },
          ]}
        />

        {error ? <Message tone="error">{error}</Message> : null}

        {loading ? (
          <p className="py-12 text-center text-[14px] text-[#554D52]">{t.loading}</p>
        ) : listSaves.length === 0 ? (
          <div className="pitaara-card px-5 py-10 text-center text-[14px] text-[#554D52]">
            {t.noSavedYet}
          </div>
        ) : (
          <>
            {filter !== "voice" && photoSaves.length > 0 ? (
              <div className="grid grid-cols-2 gap-3">
                {photoSaves.slice(0, filter === "photos" ? 12 : 2).map((post) => (
                  <Link
                    key={`grid-${post.id}`}
                    href={`/saved/${post.id}`}
                    className="flex h-[160px] flex-none items-center justify-center overflow-hidden rounded-[18px] bg-[#E7DFD6]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={post.photo_url!}
                      alt={post.original_text || "Saved photo"}
                      className="h-full w-full object-cover"
                    />
                  </Link>
                ))}
              </div>
            ) : null}

            <div className="pitaara-card overflow-hidden">
              {listSaves.map((post, idx) => {
                const name = post.sender?.name ?? "Member";
                const displayText = post.translation?.text || post.original_text;
                const displayAudio = post.translation?.audio_url || post.audio_url;
                const subtitle = deriveShortTeaserTitle(
                  displayText,
                  displayAudio ? "voice" : "text",
                  Boolean(post.photo_url)
                );
                return (
                  <div
                    key={post.id}
                    className={`flex min-h-[68px] items-center gap-3 px-[14px] ${
                      idx > 0 ? "border-t border-[#F1E6D6]" : ""
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => post.sender?.username && openProfile(post.sender.username)}
                      aria-label={`Open ${name}’s profile`}
                      className="flex-none cursor-pointer border-0 bg-transparent p-0"
                    >
                      <AvatarCircle name={name} />
                    </button>
                    <Link
                      href={`/saved/${post.id}`}
                      className="min-w-0 flex-1 leading-[1.45]"
                    >
                      <div className="truncate font-semibold text-[#1F1A1D]">
                        {name}
                      </div>
                      <div className="truncate text-[13px] text-[#554D52]">
                        {post.circle?.name ? `${subtitle} · ${post.circle.name}` : subtitle}
                      </div>
                    </Link>

                    {displayAudio ? (
                      <AudioPlayer
                        src={displayAudio}
                        variant="iconOnly"
                        tone="soft"
                        label={name}
                      />
                    ) : null}

                    <button
                      type="button"
                      onClick={() => void removeSave(post.id)}
                      aria-label="Remove from saved"
                      className="cursor-pointer border-0 bg-transparent px-1 text-[18px] text-[#9A9195]"
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
