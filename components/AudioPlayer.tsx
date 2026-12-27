"use client";

import { useEffect, useRef, useState } from "react";
import { formatTimer } from "@/lib/format";

const WAVE_BARS = [14, 24, 34, 20, 40, 28, 36, 18, 30, 24, 38, 22, 32, 16, 26, 34, 18, 28, 14];

/**
 * Play/pause audio player styled to match Pitaara's pink circular button
 * and optional waveform bars (div-1.png / div-5.png / div-6.png / div-9.png).
 */
export function AudioPlayer({
  src,
  variant = "compact",
  playbackRate = 1,
  label,
  fallbackDuration,
  className = "",
}: {
  src: string;
  variant?: "compact" | "waveform" | "iconOnly";
  playbackRate?: number;
  label?: string;
  fallbackDuration?: number;
  className?: string;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(fallbackDuration ?? 0);
  const [error, setError] = useState(false);

  useEffect(() => {
    const el = audioRef.current;
    if (el) el.playbackRate = playbackRate;
  }, [playbackRate]);

  const [prevSrc, setPrevSrc] = useState(src);
  if (prevSrc !== src) {
    setPrevSrc(src);
    setPlaying(false);
    setCurrentTime(0);
    setError(false);
    setDuration(fallbackDuration ?? 0);
  }

  function togglePlay() {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
    } else {
      el.playbackRate = playbackRate;
      el.play().catch(() => setError(true));
    }
  }

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  return (
    <div className={`inline-flex items-center gap-3 ${variant === "waveform" ? "w-full" : ""} ${className}`}>
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
            setDuration(e.currentTarget.duration);
          }
        }}
        onError={() => setError(true)}
      />

      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? "Pause audio" : "Play audio"}
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-hot-pink text-white shadow-sm transition active:scale-95"
      >
        {playing ? (
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
            <rect x="6" y="5" width="4" height="14" rx="1" />
            <rect x="14" y="5" width="4" height="14" rx="1" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="ml-0.5 h-5 w-5" fill="currentColor">
            <path d="M8 5.5v13l10-6.5-10-6.5Z" />
          </svg>
        )}
      </button>

      {variant === "waveform" ? (
        <>
          <div className="flex flex-1 items-center justify-between gap-[3px] h-10" aria-hidden="true">
            {WAVE_BARS.map((height, idx) => {
              const active = idx / WAVE_BARS.length <= progress;
              return (
                <span
                  key={idx}
                  className={`w-[3px] rounded-full transition-colors ${
                    active ? "bg-hot-pink" : "bg-hot-pink/25"
                  }`}
                  style={{ height: `${height}px` }}
                />
              );
            })}
          </div>
          <span className="shrink-0 text-xs font-semibold tabular-nums text-ink">
            {error ? "—" : `${formatTimer(currentTime)} / ${formatTimer(duration)}`}
          </span>
        </>
      ) : variant === "compact" && label ? (
        <span className="text-sm font-semibold text-ink">
          {label}
          {duration > 0 ? ` · ${formatTimer(duration)}` : ""}
        </span>
      ) : null}
    </div>
  );
}
