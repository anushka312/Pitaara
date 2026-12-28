"use client";

import { useRouter } from "next/navigation";
import { type ChangeEvent, useEffect, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { BigButton } from "@/components/BigButton";
import { ChevronLeftIcon, RefreshIcon } from "@/components/Icons";
import { Message } from "@/components/Message";
import { useI18n } from "@/components/I18nProvider";
import { RecordModal } from "@/components/record/RecordModal";
import { formatTimer, languageLabel } from "@/lib/format";
import {
  blobToDataUrl,
  loadPendingDraft,
  savePendingDraft,
  type PendingMomentDraft,
} from "@/lib/recorder";

interface PeerOption {
  userId: string;
  circleId: string;
  name: string;
  language: string;
  style: string;
  gender: string | null;
}

interface CircleApiItem {
  id: string;
  my_status: "invited" | "joined";
  members: Array<{
    user_id: string;
    name: string;
    language?: string;
    style?: string;
    gender?: string | null;
  }>;
}

/**
 * Review / Check your moment screen matching pitaara-ui_(3).html,
 * including the real Sarvam "How [Name] will read it" translation preview.
 */
export function CheckMomentClient({ myUserId = "" }: { myUserId?: string }) {
  const router = useRouter();
  const { t, lang } = useI18n();
  const [draft, setDraft] = useState<PendingMomentDraft | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoFilename, setPhotoFilename] = useState<string | null>(null);
  const [redoOpen, setRedoOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [peers, setPeers] = useState<PeerOption[]>([]);
  const [selectedPeerId, setSelectedPeerId] = useState<string>("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewSourceSnapshot, setPreviewSourceSnapshot] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    let savedDraft: PendingMomentDraft | null = null;
    queueMicrotask(() => {
      if (cancelled) return;
      savedDraft = loadPendingDraft();
      setDraft(savedDraft);
      setTranscript(savedDraft?.transcript ?? "");
      setPhotoDataUrl(savedDraft?.photoDataUrl ?? null);
      setPhotoFilename(savedDraft?.photoFilename ?? null);
      setHydrated(true);
    });

    fetch("/api/circles")
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { circles?: CircleApiItem[] };
        if (cancelled) return;
        const byUser = new Map<string, PeerOption>();
        let replyPeerId = "";
        for (const circle of data.circles ?? []) {
          if (circle.my_status !== "joined") continue;
          for (const member of circle.members) {
            if (member.user_id === myUserId) continue;
            if (!byUser.has(member.user_id)) {
              byUser.set(member.user_id, {
                userId: member.user_id,
                circleId: circle.id,
                name: member.name,
                language: member.language || "en-IN",
                style: member.style || "simple",
                gender: member.gender ?? null,
              });
            }
            if (savedDraft?.replyToCircleId && circle.id === savedDraft.replyToCircleId && !replyPeerId) {
              replyPeerId = member.user_id;
            }
          }
        }
        const list = Array.from(byUser.values());
        setPeers(list);
        if (replyPeerId) setSelectedPeerId(replyPeerId);
        else if (list.length > 0) setSelectedPeerId(list[0].userId);
      })
      .catch(() => {
        // Preview is optional; keep Check screen usable even if peers fail to load.
      });

    return () => {
      cancelled = true;
    };
  }, [myUserId]);

  const activePeer =
    peers.find((p) => p.userId === selectedPeerId) ?? peers[0] ?? null;

  async function handleGeneratePreview() {
    const cleaned = transcript.trim();
    if (!cleaned || !activePeer) return;
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const res = await fetch("/api/transcribe/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: cleaned,
          target_language: activePeer.language,
          style: activePeer.style || "simple",
          source_language: draft?.detectedLanguage ?? undefined,
          speaker_gender: activePeer.gender ?? undefined,
        }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok || !data.text) {
        setPreviewError(data.error ?? "Could not preview translation.");
        return;
      }
      setPreviewText(data.text);
      setPreviewSourceSnapshot(`${activePeer.userId}:${cleaned}`);
    } catch {
      setPreviewError("Could not reach the server to preview translation.");
    } finally {
      setPreviewLoading(false);
    }
  }

  async function handlePhotoPick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError("Photo must be under 5 MB.");
      return;
    }
    setError(null);
    const dataUrl = await blobToDataUrl(file);
    setPhotoDataUrl(dataUrl);
    setPhotoFilename(file.name);
  }

  function proceed(mode: "now" | "recap") {
    const cleaned = transcript.trim();
    if (!cleaned && !draft?.audioDataUrl && !photoDataUrl) {
      setError("Please record a voice note, write a message, or add a photo.");
      return;
    }

    savePendingDraft({
      audioDataUrl: draft?.audioDataUrl ?? null,
      audioFilename: draft?.audioFilename ?? null,
      audioMimeType: draft?.audioMimeType ?? null,
      durationSeconds: draft?.durationSeconds ?? 0,
      transcript: cleaned,
      detectedLanguage: draft?.detectedLanguage ?? null,
      photoDataUrl,
      photoFilename,
      replyToPostId: draft?.replyToPostId ?? null,
      replyToCircleId: draft?.replyToCircleId ?? null,
      replyToText: draft?.replyToText ?? null,
      deliveryMode: mode,
    });

    router.push(`/send?mode=${mode}`);
  }

  if (!hydrated) {
    return <p className="py-16 text-center text-[14px] text-[#554D52]">{t.loading}</p>;
  }

  const peerFirstName = activePeer?.name.split(/\s+/)[0] || activePeer?.name || "";
  const previewIsStale =
    Boolean(activePeer) &&
    Boolean(previewText) &&
    previewSourceSnapshot !== `${activePeer?.userId}:${transcript.trim()}`;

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
          {t.checkTitle}
        </h1>
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-[14px] pt-1 pb-3">
        {error ? <Message tone="error">{error}</Message> : null}

        <div className="pitaara-card overflow-hidden">
          <div className="flex min-h-[68px] items-center gap-3 px-[14px]">
            <div className="flex-1 leading-[1.45]">
              <div className="font-semibold text-[#1F1A1D]">{t.yourVoice}</div>
              <div className="text-[13px] tabular-nums text-[#554D52]">
                {draft?.audioDataUrl
                  ? formatTimer(draft.durationSeconds || 0)
                  : t.type}
              </div>
            </div>
            {draft?.audioDataUrl ? (
              <AudioPlayer
                src={draft.audioDataUrl}
                variant="iconOnly"
                tone="soft"
                label="recording"
                fallbackDuration={draft.durationSeconds}
              />
            ) : null}
            <button
              type="button"
              onClick={() => setRedoOpen(true)}
              aria-label={t.redo}
              className="flex h-[44px] w-[44px] flex-none cursor-pointer items-center justify-center rounded-full border border-[#F1E6D6] bg-white p-0 text-[#1F1A1D]"
            >
              <RefreshIcon className="h-[18px] w-[18px]" />
            </button>
          </div>
        </div>

        <label className="flex flex-col gap-[6px] text-[13px] font-bold text-[#554D52]">
          {t.transcriptLabel}
          <textarea
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder={t.transcriptPlaceholder}
            className="pitaara-textarea h-[120px] resize-none p-[14px]"
          />
        </label>

        {/* "How [Name] will read it" real Sarvam translation preview */}
        {activePeer && transcript.trim() ? (
          <div className="pitaara-card flex flex-col gap-2.5 p-[14px]">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-[13px] font-bold text-[#1F1A1D]">
                  How {peerFirstName} will read it
                </div>
                <div className="text-[12px] text-[#554D52]">
                  {languageLabel(activePeer.language, lang)} · {activePeer.style || "simple"}
                </div>
              </div>
              <button
                type="button"
                disabled={previewLoading}
                onClick={() => void handleGeneratePreview()}
                className="shrink-0 cursor-pointer rounded-[10px] border border-[#F1E6D6] bg-[#FFEBD9] px-3 py-1.5 text-[12px] font-bold text-[#B8430A] disabled:opacity-55"
              >
                {previewLoading
                  ? "Checking…"
                  : previewText && !previewIsStale
                  ? "Refresh"
                  : "Preview"}
              </button>
            </div>

            {peers.length > 1 ? (
              <select
                aria-label="Choose person to preview"
                value={activePeer.userId}
                onChange={(e) => {
                  setSelectedPeerId(e.target.value);
                  setPreviewError(null);
                }}
                className="pitaara-input h-[40px] px-3 text-[13px]"
              >
                {peers.map((peer) => (
                  <option key={peer.userId} value={peer.userId}>
                    {peer.name} ({languageLabel(peer.language, lang)})
                  </option>
                ))}
              </select>
            ) : null}

            {previewError ? (
              <p className="m-0 text-[12px] font-medium text-[#8C1C30]">{previewError}</p>
            ) : previewText ? (
              <div className="rounded-[12px] border border-[#F0D48A] bg-[#FFF3C9] px-3 py-2.5 text-[14px] leading-relaxed text-[#1F1A1D]">
                {previewText}
                {previewIsStale ? (
                  <div className="mt-1 text-[11px] text-[#6B6367]">
                    Message changed — tap Preview to update.
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="m-0 text-[12px] text-[#6B6367]">
                Tap Preview to see how Sarvam writes this for {peerFirstName}.
              </p>
            )}
          </div>
        ) : null}

        {draft?.replyToText ? (
          <div className="rounded-[14px] border border-[#F0D48A] bg-[#FFF3C9] px-3.5 py-3 text-[13px] text-[#1F1A1D]">
            <span className="font-bold">{t.replyingTo}: </span>
            {draft.replyToText}
          </div>
        ) : null}

        {photoDataUrl ? (
          <div className="relative overflow-hidden rounded-[18px] bg-[#E7DFD6]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photoDataUrl}
              alt="Moment preview"
              className="max-h-[200px] w-full object-cover"
            />
            <button
              type="button"
              onClick={() => {
                setPhotoDataUrl(null);
                setPhotoFilename(null);
              }}
              className="absolute top-3 right-3 cursor-pointer rounded-[10px] border border-[#F1E6D6] bg-white px-3 py-1 text-[12px] font-semibold text-[#1F1A1D]"
            >
              {t.removePhoto}
            </button>
          </div>
        ) : (
          <label className="flex min-h-[130px] flex-1 cursor-pointer items-center justify-center rounded-[18px] bg-[#E7DFD6] text-[15px] font-medium text-[#554D52]">
            + {t.addPhotoOptional}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handlePhotoPick}
              className="sr-only"
            />
          </label>
        )}
      </main>

      <div className="flex flex-none flex-col gap-[10px] pt-3 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
        <BigButton variant="primary" onClick={() => proceed("now")}>
          {t.sendToSomeone}
        </BigButton>
        <BigButton variant="secondary" onClick={() => proceed("recap")}>
          {t.putInPitaara}
        </BigButton>
      </div>

      <RecordModal
        open={redoOpen}
        onClose={() => {
          setRedoOpen(false);
          const refreshed = loadPendingDraft();
          if (refreshed) {
            setDraft(refreshed);
            setTranscript(refreshed.transcript ?? "");
          }
        }}
        defaultDeliveryMode={draft?.deliveryMode}
      />
    </div>
  );
}
