"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { GiftBoxIcon, SendIcon } from "@/components/Icons";
import { Loading } from "@/components/Loading";
import { Message } from "@/components/Message";
import type { CircleType, PostDelivery } from "@/lib/types";

interface JoinedCircleOption {
  id: string;
  name: string | null;
  type: CircleType;
  my_status: "invited" | "joined";
}

export function RecordClient() {
  const router = useRouter();
  const [circles, setCircles] = useState<JoinedCircleOption[]>([]);
  const [loadingCircles, setLoadingCircles] = useState(true);
  const [circleId, setCircleId] = useState("");
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [transcript, setTranscript] = useState("");
  const [languageCode, setLanguageCode] = useState("unknown");
  const [delivery, setDelivery] = useState<PostDelivery>("now");
  const [transcribing, setTranscribing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/circles")
      .then(async (response) => {
        const data = (await response.json()) as {
          circles?: JoinedCircleOption[];
        };
        if (!active) return;
        const joined = (data.circles ?? []).filter(
          (c) => c.my_status === "joined"
        );
        setCircles(joined);
        if (joined.length > 0) setCircleId(joined[0].id);
      })
      .catch(() => {
        if (active) setError("Could not load your circles.");
      })
      .finally(() => {
        if (active) setLoadingCircles(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleTranscribe() {
    if (!audioFile) {
      setError("Pick a short audio clip (max 30 seconds) first.");
      return;
    }
    setError(null);
    setNotice(null);
    setTranscribing(true);
    try {
      const formData = new FormData();
      formData.append("file", audioFile);
      formData.append("language_code", languageCode);

      const response = await fetch("/api/transcribe", {
        method: "POST",
        body: formData,
      });
      const data = (await response.json()) as {
        error?: string;
        transcript?: string;
        language_code?: string | null;
      };
      if (!response.ok) {
        setError(data.error ?? "Could not transcribe this clip.");
        return;
      }
      setTranscript(data.transcript ?? "");
      if (data.language_code) setLanguageCode(data.language_code);
      setNotice("Transcribed! Review or edit the text, then save your draft.");
    } catch {
      setError("Could not reach the server.");
    } finally {
      setTranscribing(false);
    }
  }

  async function handleSaveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (!circleId) {
      setError("Create or join a circle in People first.");
      return;
    }

    if (!audioFile && !transcript.trim() && !photoFile) {
      setError("Add a voice clip, text note, or photo first.");
      return;
    }

    setSaving(true);
    try {
      const formData = new FormData();
      formData.append("circle_id", circleId);
      formData.append("kind", audioFile ? "voice" : "text");
      formData.append("delivery", delivery);
      if (transcript.trim()) formData.append("original_text", transcript.trim());
      if (languageCode && languageCode !== "unknown") {
        formData.append("original_language", languageCode);
      }
      if (audioFile) formData.append("file", audioFile);
      if (photoFile) formData.append("photo", photoFile);

      const response = await fetch("/api/posts", {
        method: "POST",
        body: formData,
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Could not save draft.");
        return;
      }

      router.push(`/chat/${circleId}`);
      router.refresh();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setSaving(false);
    }
  }

  if (loadingCircles) {
    return <Loading label="Loading your circles..." />;
  }

  return (
    <form onSubmit={handleSaveDraft} className="pitaara-card space-y-4 rounded-[30px] p-5">
      {error ? <Message tone="error">{error}</Message> : null}
      {notice ? <Message tone="success">{notice}</Message> : null}

      <div className="space-y-1.5">
        <label htmlFor="rec-circle" className="block text-[13px] font-bold text-ink">
          Circle or chat
        </label>
        <select
          id="rec-circle"
          value={circleId}
          onChange={(e) => setCircleId(e.target.value)}
          className="pitaara-input h-12 w-full rounded-2xl px-4 text-sm font-medium"
        >
          {circles.map((c) => (
            <option key={c.id} value={c.id}>
              {c.type === "direct" ? "Direct chat" : c.name || c.type}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        <label htmlFor="rec-audio" className="block text-[13px] font-bold text-ink">
          Voice clip <span className="font-medium text-subtle">(max 30s, 10 MB)</span>
        </label>
        <input
          id="rec-audio"
          type="file"
          accept="audio/*,.wav,.mp3,.m4a,.ogg,.opus,.webm,.flac,.aac"
          onChange={(e) => setAudioFile(e.target.files?.[0] ?? null)}
          className="block w-full text-xs text-muted file:mr-3 file:cursor-pointer file:rounded-xl file:border-0 file:bg-primary-soft file:px-3.5 file:py-2 file:text-xs file:font-bold file:text-plum"
        />
        {audioFile ? (
          <BigButton
            variant="secondary"
            className="min-h-10 py-2 text-xs"
            disabled={transcribing}
            onClick={handleTranscribe}
          >
            {transcribing ? "Transcribing..." : "Transcribe with Sarvam"}
          </BigButton>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="rec-text" className="block text-[13px] font-bold text-ink">
          Message / transcript
        </label>
        <textarea
          id="rec-text"
          rows={4}
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          placeholder="Transcript appears here, or write a moment..."
          className="pitaara-input w-full rounded-2xl px-4 py-3 text-sm"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="rec-photo" className="block text-[13px] font-bold text-ink">
          Photo <span className="font-medium text-subtle">(optional, max 5 MB)</span>
        </label>
        <input
          id="rec-photo"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
          className="block w-full text-xs text-muted file:mr-3 file:cursor-pointer file:rounded-xl file:border-0 file:bg-surface-muted file:px-3.5 file:py-2 file:text-xs file:font-bold file:text-ink"
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => setDelivery("now")}
          className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-2xl text-xs font-bold transition ${
            delivery === "now"
              ? "bg-plum text-white shadow-xs"
              : "bg-surface-muted text-muted hover:text-ink"
          }`}
        >
          <SendIcon className="h-3.5 w-3.5" />
          <span>Send now</span>
        </button>
        <button
          type="button"
          onClick={() => setDelivery("recap")}
          className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-2xl text-xs font-bold transition ${
            delivery === "recap"
              ? "bg-marigold text-[#3E2400] shadow-xs"
              : "bg-surface-muted text-muted hover:text-ink"
          }`}
        >
          <GiftBoxIcon className="h-3.5 w-3.5" />
          <span>Weekly box</span>
        </button>
      </div>

      <BigButton type="submit" disabled={saving || circles.length === 0}>
        {saving ? "Saving draft..." : "Save draft"}
      </BigButton>
    </form>
  );
}
