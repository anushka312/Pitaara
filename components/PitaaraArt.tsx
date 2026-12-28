"use client";

import { avatarColorClass } from "@/lib/format";

/**
 * Displays the real Pitaara logo asset from public/logo.png — never redraws the logo.
 */
export function PitaaraLogoMark({
  size = "md",
  framed = false,
  wiggle = false,
  className = "",
}: {
  size?: "xs" | "sm" | "login" | "md" | "box" | "opening" | "lg" | "welcome";
  framed?: boolean;
  wiggle?: boolean;
  className?: string;
}) {
  const sizeClass =
    size === "xs"
      ? "h-10 w-10 rounded-[12px]"
      : size === "sm"
      ? "h-16 w-16 rounded-[18px]"
      : size === "login"
      ? "h-[154px] w-[150px] rounded-[28px]"
      : size === "box"
      ? "h-[234px] w-[230px] rounded-[28px]"
      : size === "opening"
      ? "h-[275px] w-[270px] rounded-[28px]"
      : size === "welcome"
      ? "h-[306px] w-[300px] rounded-[28px]"
      : size === "lg"
      ? "h-[275px] w-[270px] rounded-[28px]"
      : "h-[234px] w-[230px] rounded-[28px]";

  const frameClass = framed ? "pitaara-logo-frame" : "pitaara-logo-box";

  return (
    <div
      className={`inline-flex flex-none items-center justify-center overflow-hidden ${frameClass} ${sizeClass} ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo.png"
        alt="Pitaara. Good things spill out."
        className={`h-full w-full object-contain ${framed ? "p-[6px]" : ""} ${
          wiggle ? "animate-pitaara-wiggle" : ""
        }`}
      />
    </div>
  );
}

/**
 * Backward-compatible logo export using the real logo file (no SVG redraw).
 */
export function PitaaraLogo({
  size = "md",
  framed = false,
  wiggle = false,
  className = "",
}: {
  color?: string;
  micColor?: string;
  size?: "sm" | "md" | "lg";
  framed?: boolean;
  wiggle?: boolean;
  className?: string;
}) {
  if (size === "sm") {
    return (
      <span className={`inline-flex items-center gap-2 ${className}`}>
        <PitaaraLogoMark size="xs" />
        <span className="d text-lg font-extrabold text-[#1F1A1D]">Pitaara</span>
      </span>
    );
  }
  return (
    <PitaaraLogoMark
      size={size === "lg" ? "welcome" : "box"}
      framed={framed}
      wiggle={wiggle}
      className={className}
    />
  );
}

/**
 * Exact solid-colour avatar circle or photo from pitaara-ui_(1).html.
 */
export function AvatarCircle({
  name,
  photoUrl,
  size = "md",
  className = "",
}: {
  name: string;
  photoUrl?: string | null;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const initial = (name?.trim()?.[0] || "?").toUpperCase();
  const sizeClass =
    size === "sm"
      ? "h-9 w-9 text-xs"
      : size === "lg"
      ? "h-[88px] w-[88px] text-[28px]"
      : size === "xl"
      ? "h-[96px] w-[96px] text-[34px]"
      : "h-[44px] w-[44px] text-[15px]";

  if (photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt={name}
        className={`${sizeClass} flex-none rounded-full object-cover ${className}`}
      />
    );
  }

  return (
    <span
      className={`${sizeClass} ${avatarColorClass(
        name || "p"
      )} inline-flex flex-none items-center justify-center rounded-full font-bold ${className}`}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}

/**
 * Group avatar showing a clean 2x2 collage of member photos/initials inside a circle.
 */
export function GroupAvatar({
  name,
  members = [],
  size = "md",
  className = "",
}: {
  name: string;
  members?: Array<{ name: string; photo_url?: string | null }>;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const sizeClass =
    size === "sm"
      ? "h-9 w-9 text-[9px]"
      : size === "lg"
      ? "h-[88px] w-[88px] text-[18px]"
      : "h-[44px] w-[44px] text-[10px]";

  const tiles = members.filter((m) => m.name?.trim() || m.photo_url).slice(0, 4);

  if (tiles.length === 0) {
    return <AvatarCircle name={name} size={size} className={className} />;
  }

  if (tiles.length === 1) {
    return (
      <AvatarCircle
        name={tiles[0].name || name}
        photoUrl={tiles[0].photo_url}
        size={size}
        className={className}
      />
    );
  }

  const gridClass = tiles.length === 2 ? "grid-cols-2 grid-rows-1" : "grid-cols-2 grid-rows-2";

  return (
    <span
      aria-label={name}
      className={`${sizeClass} ${gridClass} inline-grid flex-none gap-[1px] overflow-hidden rounded-full bg-white ring-1 ring-[#F1E6D6] ${className}`}
    >
      {tiles.map((member, idx) => {
        const spanClass = tiles.length === 3 && idx === 0 ? "row-span-2" : "";
        const initial = (member.name?.trim()?.[0] || "?").toUpperCase();
        if (member.photo_url) {
          return (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={`${member.name}-${idx}`}
              src={member.photo_url}
              alt={member.name}
              className={`${spanClass} h-full w-full object-cover`}
            />
          );
        }
        return (
          <span
            key={`${member.name}-${idx}`}
            className={`${spanClass} ${avatarColorClass(
              member.name || String(idx)
            )} flex h-full w-full items-center justify-center font-bold leading-none`}
            aria-hidden="true"
          >
            {initial}
          </span>
        );
      })}
    </span>
  );
}
