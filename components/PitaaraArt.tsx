"use client";

import { useId } from "react";
import { avatarColorClass } from "@/lib/format";

/**
 * Signature hand-drawn Pitaara wordmark with the pink microphone replacing the "i".
 * Reserved exclusively for brand identity moments.
 */
export function PitaaraLogo({
  color = "#9B1D56",
  micColor = "#E5205A",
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
      ? "text-[1.75rem] leading-none"
      : "text-[2.6rem] leading-none";
  const micClass =
    size === "lg"
      ? "h-12 w-5 mx-0.5 -mb-1"
      : size === "sm"
      ? "h-5 w-2.5 mx-[1px] -mb-0.5"
      : "h-8 w-3.5 mx-[2px] -mb-0.5";

  const stripeColor =
    color.toLowerCase() === micColor.toLowerCase() ? "#9B1D56" : "#FBF6EC";

  return (
    <span
      className={`inline-flex items-baseline font-brand tracking-tight select-none ${textClass} ${className}`}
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
        <line x1="7" y1="9" x2="17" y2="9" stroke={stripeColor} strokeWidth="1.6" strokeLinecap="round" />
        <line x1="7" y1="13" x2="17" y2="13" stroke={stripeColor} strokeWidth="1.6" strokeLinecap="round" />
        <line x1="7" y1="17" x2="17" y2="17" stroke={stripeColor} strokeWidth="1.6" strokeLinecap="round" />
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
 * Refined closed isometric Pitaara keepsake box with warm gradients and heart seal.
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
  const uid = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 240 210" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`cb-left-${uid}`} x1="40" y1="78" x2="120" y2="184" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F9A89A" />
          <stop offset="100%" stopColor="#EE8170" />
        </linearGradient>
        <linearGradient id={`cb-right-${uid}`} x1="200" y1="78" x2="120" y2="184" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EF8675" />
          <stop offset="100%" stopColor="#DE6556" />
        </linearGradient>
        <linearGradient id={`cb-top-${uid}`} x1="120" y1="40" x2="120" y2="116" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFD2C8" />
          <stop offset="100%" stopColor="#F8AFA2" />
        </linearGradient>
        <linearGradient id={`cb-heart-${uid}`} x1="120" y1="58" x2="120" y2="93" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF4F6B" />
          <stop offset="100%" stopColor="#C8184B" />
        </linearGradient>
      </defs>
      {/* Ambient ground shadow */}
      <ellipse cx="120" cy="184" rx="72" ry="12" fill="#3A121C" fillOpacity="0.14" />
      {/* Left face */}
      <path d="M40 78 L120 116 L120 184 L40 146 Z" fill={`url(#cb-left-${uid})`} stroke="#2E161E" strokeWidth="2.6" strokeLinejoin="round" />
      {/* Right face */}
      <path d="M200 78 L120 116 L120 184 L200 146 Z" fill={`url(#cb-right-${uid})`} stroke="#2E161E" strokeWidth="2.6" strokeLinejoin="round" />
      {/* Subtle ribbon bands */}
      <path d="M74 94 L86 100 L86 168 L74 162 Z" fill="#FFF6DE" fillOpacity="0.34" />
      <path d="M166 94 L154 100 L154 168 L166 162 Z" fill="#FFF6DE" fillOpacity="0.22" />
      {/* Top lid */}
      <path d="M120 40 L200 78 L120 116 L40 78 Z" fill={`url(#cb-top-${uid})`} stroke="#2E161E" strokeWidth="2.6" strokeLinejoin="round" />
      {/* Top highlight edge */}
      <path d="M48 78 L120 44 L192 78" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {showTape ? (
        <>
          <path d="M76 59 L156 97 L168 91 L88 53 Z" fill="#FFF9EA" fillOpacity="0.82" />
          <path d="M164 59 L84 97 L72 91 L152 53 Z" fill="#FFF9EA" fillOpacity="0.82" />
        </>
      ) : null}
      {showHeart ? (
        <path
          d="M120 93 C114 87 100 79 100 69.5 C100 63.2 105.2 59 111.2 59 C115.2 59 118.2 61.2 120 64.5 C121.8 61.2 124.8 59 128.8 59 C134.8 59 140 63.2 140 69.5 C140 79 126 87 120 93 Z"
          fill={`url(#cb-heart-${uid})`}
          stroke="#2E161E"
          strokeWidth="2"
        />
      ) : null}
      {/* Shipping stamp sticker */}
      <path d="M164 149 L188 138 L188 150 L164 161 Z" fill="#FFF7E4" stroke="#2E161E" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M169 152 L182 146" stroke="#9B1D56" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M169 156 L177 152" stroke="#2E161E" strokeOpacity="0.5" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Refined open isometric Pitaara keepsake box with glowing light rays,
 * playful smiling badges, heart, and celebratory confetti.
 */
export function OpenBoxArt({
  className = "h-56 w-60",
  stage = "full",
}: {
  className?: string;
  stage?: "rays" | "contents" | "full";
}) {
  const uid = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 260 230" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`ob-ray-${uid}`} x1="130" y1="44" x2="130" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF7C7" stopOpacity="0" />
          <stop offset="100%" stopColor="#FFF8D6" stopOpacity="0.82" />
        </linearGradient>
        <linearGradient id={`ob-left-${uid}`} x1="72" y1="118" x2="130" y2="202" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FAA99B" />
          <stop offset="100%" stopColor="#EC7E6E" />
        </linearGradient>
        <linearGradient id={`ob-right-${uid}`} x1="188" y1="118" x2="130" y2="202" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ED8474" />
          <stop offset="100%" stopColor="#D75F50" />
        </linearGradient>
        <linearGradient id={`ob-flap-${uid}`} x1="130" y1="72" x2="130" y2="164" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFD7CD" />
          <stop offset="100%" stopColor="#F9B5A8" />
        </linearGradient>
        <linearGradient id={`ob-heart-${uid}`} x1="130" y1="50" x2="130" y2="88" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF4F6B" />
          <stop offset="100%" stopColor="#C8184B" />
        </linearGradient>
      </defs>

      {/* Celebratory confetti */}
      {stage === "full" ? (
        <g className="animate-pitaara-confetti">
          <path d="M44 48 C53 40 58 58 67 52" stroke="#EC7024" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M72 68 C78 60 88 64 82 72 C78 76 74 70 86 64" stroke="#9B1D56" strokeWidth="3" strokeLinecap="round" />
          <path d="M84 30 C92 22 99 32 91 37" stroke="#F0386B" strokeWidth="3" strokeLinecap="round" />
          <path d="M114 18 C118 27 110 34 116 42" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" strokeOpacity="0.9" />
          <path d="M148 24 C158 18 156 35 146 39" stroke="#9B1D56" strokeWidth="3" strokeLinecap="round" />
          <path d="M182 38 C191 32 197 41 205 36" stroke="#1F5C35" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M198 68 C208 60 214 70 204 75" stroke="#EC7024" strokeWidth="3" strokeLinecap="round" />
          <circle cx="102" cy="50" r="3.4" fill="#FFFFFF" fillOpacity="0.9" />
          <circle cx="166" cy="56" r="3.2" fill="#E5205A" />
          <circle cx="132" cy="36" r="2.8" fill="#1F5C35" />
          <rect x="60" y="76" width="6" height="6" rx="1.5" fill="#9B1D56" transform="rotate(24 60 76)" />
        </g>
      ) : null}

      {/* Luminous golden rays */}
      <g className={stage === "rays" ? "animate-pitaara-ray" : ""}>
        <path d="M104 112 L72 48 L104 42 L118 112 Z" fill={`url(#ob-ray-${uid})`} />
        <path d="M122 110 L114 38 L146 38 L138 110 Z" fill={`url(#ob-ray-${uid})`} />
        <path d="M142 112 L156 42 L188 48 L156 112 Z" fill={`url(#ob-ray-${uid})`} />
      </g>

      {/* Back box interior */}
      <path d="M72 118 L130 92 L188 118 L130 144 Z" fill="#4D1819" stroke="#2E161E" strokeWidth="2.4" strokeLinejoin="round" />

      {/* Back flaps */}
      <path d="M72 118 L130 92 L106 72 L46 98 Z" fill={`url(#ob-flap-${uid})`} stroke="#2E161E" strokeWidth="2.3" strokeLinejoin="round" />
      <path d="M130 92 L188 118 L214 98 L154 72 Z" fill={`url(#ob-flap-${uid})`} stroke="#2E161E" strokeWidth="2.3" strokeLinejoin="round" />

      {/* Pop-in joyful keepsakes */}
      {stage === "contents" || stage === "full" ? (
        <g className="animate-pitaara-pop">
          {/* Laughing token */}
          <g transform="translate(86 78)">
            <circle cx="17" cy="17" r="17" fill="#FFF0AE" stroke="#2E161E" strokeWidth="2.4" />
            <path d="M9 13 L14 16 L9 19" stroke="#2E161E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M25 13 L20 16 L25 19" stroke="#2E161E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M11 22 Q17 28 23 22 Z" fill="#FFFFFF" stroke="#2E161E" strokeWidth="1.8" strokeLinejoin="round" />
          </g>
          {/* Smiling token */}
          <g transform="translate(142 82)">
            <circle cx="16.5" cy="16.5" r="16.5" fill="#FFE6B8" stroke="#2E161E" strokeWidth="2.4" />
            <circle cx="11.5" cy="13.5" r="1.9" fill="#2E161E" />
            <circle cx="21.5" cy="13.5" r="1.9" fill="#2E161E" />
            <path d="M10.5 19.5 Q16.5 25.5 22.5 19.5" stroke="#2E161E" strokeWidth="2" strokeLinecap="round" fill="none" />
          </g>
          {/* Heart */}
          <path
            d="M130 88 C124 81 110 72 110 62.5 C110 55.6 115.4 51 121.6 51 C125.6 51 128.4 53.2 130 56.5 C131.6 53.2 134.4 51 138.4 51 C144.6 51 150 55.6 150 62.5 C150 72 136 81 130 88 Z"
            fill={`url(#ob-heart-${uid})`}
            stroke="#2E161E"
            strokeWidth="2.2"
          />
          <circle cx="121" cy="59" r="2.2" fill="#FFFFFF" fillOpacity="0.65" />
          {/* Tiny floating sparkle & ribbon */}
          <rect x="118" y="106" width="5" height="9" rx="1.5" fill="#3FA796" transform="rotate(14 118 106)" />
          <path d="M136 114 Q142 110 148 116" stroke="#9B1D56" strokeWidth="2.8" strokeLinecap="round" />
        </g>
      ) : null}

      {/* Ground shadow */}
      <ellipse cx="130" cy="206" rx="68" ry="11" fill="#3A121C" fillOpacity="0.14" />
      {/* Front left face */}
      <path d="M72 118 L130 144 L130 202 L72 174 Z" fill={`url(#ob-left-${uid})`} stroke="#2E161E" strokeWidth="2.4" strokeLinejoin="round" />
      {/* Front right face */}
      <path d="M188 118 L130 144 L130 202 L188 174 Z" fill={`url(#ob-right-${uid})`} stroke="#2E161E" strokeWidth="2.4" strokeLinejoin="round" />
      {/* Front open flaps */}
      <path d="M72 118 L130 144 L106 164 L48 136 Z" fill={`url(#ob-flap-${uid})`} stroke="#2E161E" strokeWidth="2.3" strokeLinejoin="round" />
      <path d="M188 118 L130 144 L154 164 L212 136 Z" fill="#F9B5A8" stroke="#2E161E" strokeWidth="2.3" strokeLinejoin="round" />
      {/* Parcel stamp */}
      <path d="M162 172 L182 163 L182 173 L162 182 Z" fill="#FFF7E4" stroke="#2E161E" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M166 175 L177 170" stroke="#9B1D56" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Refined avatar circle with smooth pastel gradient or signed photo.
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
        className={`${sizeClass} shrink-0 rounded-full object-cover ring-2 ring-white/80 shadow-xs ${className}`}
      />
    );
  }

  return (
    <span
      className={`${sizeClass} ${avatarColorClass(name || "p")} inline-flex shrink-0 items-center justify-center rounded-full font-title font-extrabold ring-2 ring-white/80 shadow-xs ${className}`}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}
