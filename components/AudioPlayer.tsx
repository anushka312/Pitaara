"use client";

import { useEffect, useRef, useState } from "react";
import { PauseIcon, PlayIcon } from "@/components/Icons";
import { formatTimer } from "@/lib/format";

const WAVE_BARS = [12, 20, 30, 18, 34, 24, 32, 16, 26, 22, 34, 20, 28, 15, 24, 32, 17, 26, 13, 22, 16];

/**
 * Tactile audio player with crisp rose-berry play trigger, animated interactive
 * waveform bars (click to seek), and tabular time readout.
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

  function seekToRatio(ratio: number) {
    const el = audioRef.current;
    if (!el || !Number.isFinite(duration) || duration <= 0) return;
    const target = Math.max(0, Math.min(duration, ratio * duration));
    el.currentTime = target;
    setCurrentTime(target);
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
        className={`flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-gradient-to-br from-[#F2326B] to-[#AD1A53] text-white shadow-[0_8px_18px_-6px_rgba(229,32,90,0.55),inset_0_1px_0_rgba(255,255,255,0.3)] transition-all duration-180 hover:scale-105 active:scale-92 ${
          playing ? "ring-4 ring-hot-pink/18" : ""
        }`}
      >
        {playing ? (
          <PauseIcon className="h-[18px] w-[18px]" />
        ) : (
          <PlayIcon className="ml-0.5 h-[18px] w-[18px]" />
        )}
      </button>

      {variant === "waveform" ? (
        <>
          <div
            className="flex h-10 flex-1 cursor-pointer items-center justify-between gap-[3px]"
            role="slider"
            aria-label="Seek audio"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(currentTime)}
            tabIndex={0}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              if (rect.width > 0) {
                seekToRatio((e.clientX - rect.left) / rect.width);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") seekToRatio(progress + 0.1);
              if (e.key === "ArrowLeft") seekToRatio(progress - 0.1);
            }}
          >
            {WAVE_BARS.map((height, idx) => {
              const active = idx / WAVE_BARS.length <= progress;
              return (
                <span
                  key={idx}
                  className={`w-[3px] rounded-full transition-all duration-150 ${
                    active ? "bg-hot-pink" : "bg-hot-pink/22"
                  } ${playing && active ? "animate-pitaara-eq" : ""}`}
                  style={{
                    height: `${height}px`,
                    animationDelay: `${(idx % 5) * 90}ms`,
                  }}
                />
              );
            })}
          </div>
          <span className="shrink-0 rounded-full bg-surface-muted px-2.5 py-1 text-[11px] font-bold tabular-nums text-muted">
            {error ? "—" : `${formatTimer(currentTime)} / ${formatTimer(duration)}`}
          </span>
        </>
      ) : variant === "compact" && label ? (
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-ink">{label}</p>
          {duration > 0 ? (
            <p className="text-[11px] font-semibold tabular-nums text-muted">
              {formatTimer(duration)}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
