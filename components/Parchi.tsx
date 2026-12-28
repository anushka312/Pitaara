"use client";

import type { CSSProperties } from "react";
import { parchiHexColor } from "@/lib/format";
import { ImageIcon, LockIcon, MessageIcon, MicIcon } from "@/components/Icons";

export type ParchiKind = "voice" | "photo" | "note" | "sealed";

const ROTATIONS = [-6, 2, 7, -3, 5, -5];

/**
 * Signature Parchi paper slip: flat solid sender colour, one large rounded
 * top-right corner, slight tilt, teaser metadata only (never unreleased content).
 */
export function Parchi({
  senderName,
  title,
  kind = "note",
  index = 0,
  color,
  animateFlyOut = false,
  onClick,
  size = "md",
  className = "",
}: {
  senderName: string;
  title: string;
  kind?: ParchiKind;
  index?: number;
  color?: string;
  animateFlyOut?: boolean;
  onClick?: () => void;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const rot = ROTATIONS[index % ROTATIONS.length];
  const bg = color ?? parchiHexColor(senderName || String(index));

  const sizeClasses =
    size === "sm"
      ? "w-[98px] min-h-[96px] p-3"
      : size === "lg"
      ? "w-full min-h-[112px] p-4"
      : "w-[104px] min-h-[104px] p-3";

  const kindLabel =
    kind === "voice"
      ? "Voice"
      : kind === "photo"
      ? "Photo"
      : kind === "sealed"
      ? "Sealed"
      : "Note";

  const KindIcon =
    kind === "voice"
      ? MicIcon
      : kind === "photo"
      ? ImageIcon
      : kind === "sealed"
      ? LockIcon
      : MessageIcon;

  const style: CSSProperties = {
    backgroundColor: bg,
    color: "#231519",
    transform: animateFlyOut ? undefined : `rotate(${rot}deg)`,
    ["--parchi-rot" as string]: `${rot}deg`,
    animationDelay: animateFlyOut ? `${index * 110}ms` : undefined,
  };

  const inner = (
    <>
      <div className="flex items-center justify-between gap-1.5">
        <span className="truncate text-[11px] font-bold leading-none text-[#231519]">
          {senderName}
        </span>
        <KindIcon className="h-3.5 w-3.5 shrink-0 text-[#231519]/75" />
      </div>
      <div className="mt-2 font-title text-[16px] font-bold leading-[1.18] tracking-[-0.015em] text-[#231519]">
        {title}
      </div>
      <div className="mt-auto pt-2 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#231519]/65">
        {kindLabel}
      </div>
    </>
  );

  const baseClass = `parchi-slip flex flex-col text-left ${sizeClasses} ${
    animateFlyOut ? "animate-parchi-fly-out" : ""
  } ${onClick ? "cursor-pointer" : ""} ${className}`;

  if (onClick) {
    return (
      <button type="button" onClick={onClick} style={style} className={baseClass}>
        {inner}
      </button>
    );
  }

  return (
    <div style={style} className={baseClass}>
      {inner}
    </div>
  );
}
