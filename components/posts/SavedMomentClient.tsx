"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { BigButton } from "@/components/BigButton";
import { ChevronLeftIcon, PhoneIcon } from "@/components/Icons";
import { Message } from "@/components/Message";
import { AvatarCircle } from "@/components/PitaaraArt";
import { useI18n } from "@/components/I18nProvider";
import { useProfileSheet } from "@/components/profile/ProfileProvider";
import { sanitizeTelHref } from "@/lib/format";

export interface SavedMomentData {
  id: string;
  circle_id: string;
  kind: "voice" | "text";
  delivery: "now" | "recap";
  original_text: string | null;
  audio_url: string | null;
  photo_url: string | null;
  created_at: string;
  sender: {
    id: string;
    name: string;
    username: string;
    phone: string | null;
    photo_url: string | null;
  } | null;
  circle: {
    id: string;
    name: string | null;
    type: string;
  } | null;
}

/**
 * Dedicated saved-moment view so saved items (from either Chat or Pitaara)
 * open on their own page instead of jumping into a chat thread.
 */
export function SavedMomentClient({ moment }: { moment: SavedMomentData }) {
  const router = useRouter();
  const { t } = useI18n();
  const { openProfile } = useProfileSheet();
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const senderName = moment.sender?.name ?? "Member";
  const firstName = senderName.split(/\s+/)[0] || senderName;
  const telHref = sanitizeTelHref(moment.sender?.phone);
  const sourceLabel =
    moment.delivery === "recap"
      ? `${moment.circle?.name || t.pitaaraTitle} · ${t.pitaaraTitle}`
      : moment.circle?.name || t.chats;

  async function handleRemove() {
    setRemoving(true);
    setError(null);
    try {
      const res = await fetch(`/api/saves?post_id=${encodeURIComponent(moment.id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setError(t.errorGeneric);
        return;
      }
      router.push("/saved");
      router.refresh();
    } catch {
      setError(t.errorGeneric);
    } finally {
      setRemoving(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-[72px] flex-none items-center gap-3">
        <Link
          href="/saved"
          aria-label={t.back}
          className="flex h-[44px] w-[44px] flex-none items-center justify-center rounded-full border border-[#F1E6D6] bg-white text-[#1F1A1D]"
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="m-0 truncate text-[18px] font-extrabold text-[#1F1A1D]">
            {t.savedTitle}
          </h1>
          <div className="truncate text-[12px] text-[#554D52]">{sourceLabel}</div>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-4 pt-1 pb-4">
        {error ? <Message tone="error">{error}</Message> : null}

        {moment.photo_url ? (
          <div className="overflow-hidden rounded-[22px] bg-[#E7DFD6]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={moment.photo_url}
              alt={moment.original_text || `${senderName}'s saved photo`}
              className="max-h-[340px] w-full object-cover"
            />
          </div>
        ) : null}

        <div className="pitaara-card flex items-center gap-3 px-[14px] py-3.5">
          <button
            type="button"
            onClick={() => moment.sender?.username && openProfile(moment.sender.username)}
            aria-label={`Open ${senderName}’s profile`}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 border-0 bg-transparent p-0 text-left"
          >
            <AvatarCircle
              name={senderName}
              photoUrl={moment.sender?.photo_url}
              size="md"
            />
            <div className="min-w-0 flex-1 leading-[1.4]">
              <div className="truncate font-semibold text-[#1F1A1D]">{senderName}</div>
              <div className="truncate text-[12px] text-[#554D52]">{sourceLabel}</div>
            </div>
          </button>

          {telHref ? (
            <a
              href={telHref}
              aria-label={t.callName(firstName)}
              className="flex h-[44px] w-[44px] flex-none items-center justify-center rounded-full border border-[#E6F2D5] bg-[#E6F2D5] text-[#2F6B1F]"
            >
              <PhoneIcon className="h-[18px] w-[18px]" />
            </a>
          ) : null}
        </div>

        {moment.audio_url ? (
          <div className="pitaara-card p-4">
            <AudioPlayer
              src={moment.audio_url}
              variant="waveform"
              tone="primary"
              label={senderName}
            />
          </div>
        ) : null}

        {moment.original_text ? (
          <div className="pitaara-card p-5">
            <p className="m-0 whitespace-pre-wrap text-[17px] leading-[1.7] text-[#1F1A1D]">
              {moment.original_text}
            </p>
          </div>
        ) : null}
      </main>

      <div className="flex flex-none flex-col gap-[10px] pt-2 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
        <BigButton
          variant="secondary"
          disabled={removing}
          onClick={() => void handleRemove()}
        >
          {removing ? t.loading : t.removeLabel}
        </BigButton>
        <Link href="/saved" className="block">
          <BigButton variant="ghost" className="text-[#1F1A1D]">
            {t.back}
          </BigButton>
        </Link>
      </div>
    </div>
  );
}
