"use client";

import type { CSSProperties } from "react";
import { parchiHexColor } from "@/lib/format";

export type ParchiKind = "voice" | "photo" | "note" | "sealed";

const ROTATIONS = [-7, 2, 8, -5, 4, -3];

/**
 * Exact Parchi handwritten paper slip from pitaara-ui_(1).html:
 * 100x96px, radius 6px 26px 6px 6px, Kalam 21px bold title, subtle tilt, hover lift.
 */
export function Parchi({
  senderName,
  title,
  kind: _kind,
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
  void _kind;
  const rot = ROTATIONS[index % ROTATIONS.length];
  const bg = color ?? parchiHexColor(senderName || String(index));

  const sizeClasses =
    size === "sm"
      ? "w-[94px] h-[90px] p-[9px]"
      : size === "lg"
      ? "w-full min-h-[108px] p-3.5"
      : "w-[100px] h-[96px] p-[10px]";

  const style: CSSProperties = {
    backgroundColor: bg,
    color: "#2A0B1E",
    transform: animateFlyOut ? undefined : `rotate(${rot}deg)`,
    ["--parchi-rot" as string]: `${rot}deg`,
    animationDelay: animateFlyOut ? `${index * 90}ms` : undefined,
  };

  const inner = (
    <>
      <div className="truncate text-[11px] font-bold leading-tight text-[#2A0B1E]">
        {senderName}
      </div>
      <div className="parchi-handwriting mt-0.5 line-clamp-2 text-[#2A0B1E]">
        {title}
      </div>
    </>
  );

  const baseClass = `parchi-slip box-border flex shrink-0 flex-col overflow-hidden text-left ${sizeClasses} ${
    onClick ? "cursor-pointer" : ""
  } ${className}`;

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
