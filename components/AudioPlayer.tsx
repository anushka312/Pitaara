"use client";

import { useEffect, useRef, useState } from "react";
import { PauseIcon, PlayIcon } from "@/components/Icons";
import { formatTimer } from "@/lib/format";

const WAVE_BARS = [10, 18, 26, 16, 30, 22, 28, 14, 24, 18, 30, 18, 26, 13, 22, 28, 15, 24, 11, 20, 14];

/**
 * Audio player matching exact pitaara-ui_(1).html play button styles:
 * - primary: 44px #B8430A circle with white icon (Moment)
 * - soft: 44px #FFEBD9 circle with #B8430A icon (Home / Inside / Saved / Review)
 * - bubble: 40px #F3EEE9 circle with #B8430A icon (Chat / GroupChat bubbles)
 */
export function AudioPlayer({
  src,
  variant = "compact",
  tone = "primary",
  playbackRate = 1,
  label,
  fallbackDuration,
  onProgress,
  className = "",
}: {
  src: string;
  variant?: "compact" | "waveform" | "iconOnly";
  tone?: "primary" | "soft" | "bubble";
  playbackRate?: number;
  label?: string;
  fallbackDuration?: number;
  onProgress?: (ratio: number, currentTime: number, duration: number) => void;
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

  function togglePlay(e?: React.MouseEvent<HTMLButtonElement>) {
    e?.stopPropagation();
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
    const clamped = Math.max(0, Math.min(1, ratio));
    const target = clamped * duration;
    el.currentTime = target;
    setCurrentTime(target);
    onProgress?.(clamped, target, duration);
  }

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  const btnStyle =
    tone === "soft"
      ? "h-[44px] w-[44px] bg-[#FFEBD9] border border-[#FFEBD9] text-[#B8430A]"
      : tone === "bubble"
      ? "h-[40px] w-[40px] bg-[#F3EEE9] border border-[#F3EEE9] text-[#B8430A]"
      : "h-[44px] w-[44px] bg-[#B8430A] border border-[#B8430A] text-white";

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`inline-flex items-center gap-3 ${
        variant === "waveform" ? "w-full" : ""
      } ${className}`}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
          onProgress?.(0, 0, duration);
        }}
        onTimeUpdate={(e) => {
          const cur = e.currentTarget.currentTime;
          const dur =
            Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0
              ? e.currentTarget.duration
              : duration;
          setCurrentTime(cur);
          if (dur > 0) setDuration(dur);
          onProgress?.(dur > 0 ? Math.min(1, cur / dur) : 0, cur, dur);
        }}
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
        aria-label={playing ? "Pause" : label ? `Play ${label}` : "Play audio"}
        className={`flex flex-none cursor-pointer items-center justify-center rounded-full p-0 transition-transform active:scale-95 ${btnStyle}`}
      >
        {playing ? (
          <PauseIcon className={tone === "bubble" ? "h-[15px] w-[15px]" : "h-[17px] w-[17px]"} />
        ) : (
          <PlayIcon className={`ml-0.5 ${tone === "bubble" ? "h-[15px] w-[15px]" : "h-[17px] w-[17px]"}`} />
        )}
      </button>

      {variant === "waveform" ? (
        <>
          <div
            className="flex h-9 flex-1 cursor-pointer items-center justify-between gap-[3px]"
            role="slider"
            aria-label="Seek audio"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(currentTime)}
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              const rect = e.currentTarget.getBoundingClientRect();
              if (rect.width > 0) seekToRatio((e.clientX - rect.left) / rect.width);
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
                  className={`w-[3px] rounded-full transition-colors ${
                    active ? "bg-[#B8430A]" : "bg-[#F3D9C4]"
                  } ${playing && active ? "animate-pitaara-wave" : ""}`}
                  style={{
                    height: `${height}px`,
                    animationDelay: `${(idx % 5) * 80}ms`,
                  }}
                />
              );
            })}
          </div>
          <span className="shrink-0 text-xs font-semibold tabular-nums text-[#554D52]">
            {error ? "—" : `${formatTimer(currentTime)} / ${formatTimer(duration)}`}
          </span>
        </>
      ) : variant === "compact" && label ? (
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-[#1F1A1D]">{label}</p>
          {duration > 0 ? (
            <p className="text-[13px] tabular-nums text-[#554D52]">
              {formatTimer(duration)}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
