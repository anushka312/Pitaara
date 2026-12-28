"use client";

import { avatarColorClass } from "@/lib/format";

/**
 * Displays the real Pitaara logo asset from public/logo.png inside a calm
 * rounded cream frame — never redraws the logo.
 */
export function PitaaraLogoMark({
  size = "md",
  className = "",
}: {
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}) {
  const sizeClass =
    size === "xs"
      ? "h-10 w-10 rounded-[12px]"
      : size === "sm"
      ? "h-16 w-16 rounded-[18px]"
      : size === "lg"
      ? "h-56 w-56 rounded-[28px]"
      : "h-44 w-44 rounded-[24px]";

  return (
    <div
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden bg-cream ${sizeClass} ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo.png"
        alt="Pitaara — Good things spill out."
        className="h-full w-full object-contain p-1"
      />
    </div>
  );
}

/**
 * Backward-compatible logo export using the real logo file (no SVG redraw).
 */
export function PitaaraLogo({
  size = "md",
  className = "",
}: {
  color?: string;
  micColor?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  if (size === "sm") {
    return (
      <span className={`inline-flex items-center gap-2 ${className}`}>
        <PitaaraLogoMark size="xs" />
        <span className="font-title text-lg font-bold tracking-[-0.02em] text-ink">
          Pitaara
        </span>
      </span>
    );
  }
  return <PitaaraLogoMark size={size === "lg" ? "lg" : "md"} className={className} />;
}

/**
 * Flat solid-colour avatar circle or signed photo.
 */
export function AvatarCircle({
  name,
  photoUrl,
  size = "md",
  className = "",
}: {
  name: string;
  photoUrl?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const initial = (name?.trim()?.[0] || "?").toUpperCase();
  const sizeClass =
    size === "sm"
      ? "h-9 w-9 text-xs"
      : size === "lg"
      ? "h-14 w-14 text-lg"
      : "h-11 w-11 text-sm";

  if (photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt={name}
        className={`${sizeClass} shrink-0 rounded-full object-cover ${className}`}
      />
    );
  }

  return (
    <span
      className={`${sizeClass} ${avatarColorClass(name || "p")} inline-flex shrink-0 items-center justify-center rounded-full font-title font-bold ${className}`}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}

