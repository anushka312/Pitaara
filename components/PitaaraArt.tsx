"use client";

import { avatarColorClass } from "@/lib/format";

/**
 * Hand-drawn Pitaara wordmark with the pink microphone replacing the "i",
 * matching Group 6.png and the splash storyboard.
 */
export function PitaaraLogo({
  color = "#FFFFFF",
  micColor = "#FFFFFF",
  size = "md",
  className = "",
}: {
  color?: string;
  micColor?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const textClass =
    size === "lg"
      ? "text-6xl leading-none"
      : size === "sm"
      ? "text-2xl leading-none"
      : "text-4xl leading-none";
  const micClass =
    size === "lg"
      ? "h-12 w-5 mx-0.5 -mb-1"
      : size === "sm"
      ? "h-5 w-2.5 mx-[1px] -mb-0.5"
      : "h-8 w-3.5 mx-[2px] -mb-0.5";

  return (
    <span
      className={`inline-flex items-baseline font-heading tracking-tight ${textClass} ${className}`}
      style={{ color }}
      aria-label="Pitaara"
    >
      <span>P</span>
      <svg
        viewBox="0 0 24 52"
        className={`inline-block shrink-0 ${micClass}`}
        fill="none"
        aria-hidden="true"
      >
        <rect x="6" y="4" width="12" height="20" rx="6" fill={micColor} />
        <line x1="7" y1="9" x2="17" y2="9" stroke={color === micColor ? "#A0215F" : "#FFFACB"} strokeWidth="1.6" strokeLinecap="round" />
        <line x1="7" y1="13" x2="17" y2="13" stroke={color === micColor ? "#A0215F" : "#FFFACB"} strokeWidth="1.6" strokeLinecap="round" />
        <line x1="7" y1="17" x2="17" y2="17" stroke={color === micColor ? "#A0215F" : "#FFFACB"} strokeWidth="1.6" strokeLinecap="round" />
        <path
          d="M4 18C4 23.5228 7.58172 28 12 28C16.4183 28 20 23.5228 20 18"
          stroke={micColor}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <rect x="10.2" y="28" width="3.6" height="21" rx="1.8" fill={micColor} />
      </svg>
      <span>taara</span>
    </span>
  );
}

/**
 * Closed peach isometric Pitaara box with heart on lid (matches div-3.png).
 */
export function ClosedBoxArt({
  className = "h-48 w-52",
  showTape = false,
  showHeart = true,
}: {
  className?: string;
  showTape?: boolean;
  showHeart?: boolean;
}) {
  return (
    <svg viewBox="0 0 240 210" className={className} fill="none" aria-hidden="true">
      {/* Ground shadow */}
      <ellipse cx="120" cy="182" rx="74" ry="13" fill="#2B1A1F" fillOpacity="0.08" />
      {/* Left face */}
      <path d="M40 78 L120 116 L120 184 L40 146 Z" fill="#F59B8C" stroke="#2B1A1F" strokeWidth="3" strokeLinejoin="round" />
      {/* Right face */}
      <path d="M200 78 L120 116 L120 184 L200 146 Z" fill="#EF8575" stroke="#2B1A1F" strokeWidth="3" strokeLinejoin="round" />
      {/* Top lid */}
      <path d="M120 40 L200 78 L120 116 L40 78 Z" fill="#F9C1B6" stroke="#2B1A1F" strokeWidth="3" strokeLinejoin="round" />
      {showTape ? (
        <>
          <path d="M76 59 L156 97 L168 91 L88 53 Z" fill="#FFF9EA" fillOpacity="0.78" />
          <path d="M164 59 L84 97 L72 91 L152 53 Z" fill="#FFF9EA" fillOpacity="0.78" />
        </>
      ) : null}
      {showHeart ? (
        <path
          d="M120 93 C114 87 101 79 101 70 C101 64 106 60 112 60 C116 60 118.5 62 120 65 C121.5 62 124 60 128 60 C134 60 139 64 139 70 C139 79 126 87 120 93 Z"
          fill="#EC3E45"
        />
      ) : null}
      {/* Small parcel label */}
      <path d="M168 148 L187 139 L187 148 L168 157 Z" fill="#FFF6DE" stroke="#2B1A1F" strokeWidth="1.5" />
    </svg>
  );
}

/**
 * Open peach isometric Pitaara box with rays, laughing/smiling badges, heart, and confetti
 * (matches 03–06 opening animation frames, div.png, and div-2.png).
 */
export function OpenBoxArt({
  className = "h-56 w-60",
  stage = "full",
}: {
  className?: string;
  stage?: "rays" | "contents" | "full";
}) {
  return (
    <svg viewBox="0 0 260 230" className={className} fill="none" aria-hidden="true">
      {/* Confetti ribbons */}
      {stage === "full" ? (
        <g className="animate-pitaara-confetti">
          <path d="M46 46 C54 40 58 56 66 52" stroke="#F36911" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M72 68 C78 60 88 64 82 72 C78 76 74 70 86 64" stroke="#A0215F" strokeWidth="3" strokeLinecap="round" />
          <path d="M84 32 C92 24 98 34 90 38" stroke="#F47FA8" strokeWidth="3" strokeLinecap="round" />
          <path d="M114 20 C118 28 110 34 116 42" stroke="#FDB022" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M148 26 C158 20 156 36 146 40" stroke="#A0215F" strokeWidth="3" strokeLinecap="round" />
          <path d="M182 40 C190 34 196 42 204 38" stroke="#FE9E91" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M196 68 C206 60 212 70 202 74" stroke="#3D7A2C" strokeWidth="3" strokeLinecap="round" />
          <path d="M106 54 C112 46 116 58 122 50" stroke="#B5B23E" strokeWidth="3" strokeLinecap="round" />
          <path d="M164 62 C170 54 176 58 184 52" stroke="#FDB022" strokeWidth="3" strokeLinecap="round" />
          <path d="M132 48 C138 42 142 52 136 56" stroke="#EC3E45" strokeWidth="2.8" strokeLinecap="round" />
        </g>
      ) : null}

      {/* Golden light rays */}
      <g className={stage === "rays" ? "animate-pitaara-ray" : ""}>
        <path d="M104 112 L80 56 L104 52 L116 112 Z" fill="#FFF2A8" fillOpacity="0.65" />
        <path d="M122 110 L118 46 L142 46 L138 110 Z" fill="#FFF2A8" fillOpacity="0.7" />
        <path d="M142 112 L156 54 L180 58 L156 112 Z" fill="#FFF2A8" fillOpacity="0.65" />
      </g>

      {/* Back box interior */}
      <path d="M72 118 L130 92 L188 118 L130 144 Z" fill="#5A1C16" stroke="#2B1A1F" strokeWidth="2.5" strokeLinejoin="round" />

      {/* Back left & right open flaps */}
      <path d="M72 118 L130 92 L106 72 L46 98 Z" fill="#F9C1B6" stroke="#2B1A1F" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M130 92 L188 118 L214 98 L154 72 Z" fill="#F9C1B6" stroke="#2B1A1F" strokeWidth="2.4" strokeLinejoin="round" />

      {/* Pop-in faces & heart */}
      {stage === "contents" || stage === "full" ? (
        <g className="animate-pitaara-pop">
          {/* Laughing badge */}
          <g transform="translate(88 80)">
            <circle cx="16" cy="16" r="16" fill="#FCE59B" stroke="#2B1A1F" strokeWidth="2.5" />
            <path d="M8 12 L13 15 L8 18" stroke="#2B1A1F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M24 12 L19 15 L24 18" stroke="#2B1A1F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M11 21 Q16 27 21 21 Z" fill="#FFFFFF" stroke="#2B1A1F" strokeWidth="1.8" strokeLinejoin="round" />
          </g>
          {/* Smiling badge */}
          <g transform="translate(142 84)">
            <circle cx="16" cy="16" r="16" fill="#FCE59B" stroke="#2B1A1F" strokeWidth="2.5" />
            <circle cx="11" cy="13" r="1.8" fill="#2B1A1F" />
            <circle cx="21" cy="13" r="1.8" fill="#2B1A1F" />
            <path d="M10 19 Q16 25 22 19" stroke="#2B1A1F" strokeWidth="2" strokeLinecap="round" fill="none" />
          </g>
          {/* Heart */}
          <path
            d="M130 88 C124 81 111 72 111 63 C111 56 116 52 122 52 C126 52 128.5 54 130 57 C131.5 54 134 52 138 52 C144 52 149 56 149 63 C149 72 136 81 130 88 Z"
            fill="#EC3E45"
            stroke="#2B1A1F"
            strokeWidth="2.2"
          />
          {/* Tiny floating bits */}
          <rect x="118" y="106" width="5" height="9" rx="1" fill="#5BB5B0" transform="rotate(14 118 106)" />
          <path d="M136 114 Q142 110 148 116" stroke="#6B7FF2" strokeWidth="3" strokeLinecap="round" />
        </g>
      ) : null}

      {/* Box shadow */}
      <ellipse cx="130" cy="204" rx="68" ry="12" fill="#2B1A1F" fillOpacity="0.1" />
      {/* Front left face */}
      <path d="M72 118 L130 144 L130 202 L72 174 Z" fill="#F59B8C" stroke="#2B1A1F" strokeWidth="2.6" strokeLinejoin="round" />
      {/* Front right face */}
      <path d="M188 118 L130 144 L130 202 L188 174 Z" fill="#EF8575" stroke="#2B1A1F" strokeWidth="2.6" strokeLinejoin="round" />
      {/* Front left & right open flaps */}
      <path d="M72 118 L130 144 L106 164 L48 136 Z" fill="#F9C1B6" stroke="#2B1A1F" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M188 118 L130 144 L154 164 L212 136 Z" fill="#F7B3A7" stroke="#2B1A1F" strokeWidth="2.4" strokeLinejoin="round" />
      {/* Small shipping sticker */}
      <path d="M164 172 L182 164 L182 172 L164 180 Z" fill="#FFF6DE" stroke="#2B1A1F" strokeWidth="1.4" />
    </svg>
  );
}

/**
 * Colored initial circle or real signed photo avatar.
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
      ? "h-9 w-9 text-sm"
      : size === "lg"
      ? "h-14 w-14 text-xl"
      : "h-11 w-11 text-base";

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
      className={`${sizeClass} ${avatarColorClass(name || "p")} inline-flex shrink-0 items-center justify-center rounded-full font-bold ${className}`}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}
