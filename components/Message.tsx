import type { ReactNode } from "react";

type MessageTone = "info" | "success" | "error";

export interface MessageProps {
  tone?: MessageTone;
  title?: string;
  children: ReactNode;
  className?: string;
}

const toneClasses: Record<MessageTone, string> = {
  info: "bg-[#FFF3C9] border-[#F0D48A] text-[#1F1A1D]",
  success: "bg-[#E6F2D5] border-[#2F6B1F]/25 text-[#2F6B1F]",
  error: "bg-[#FAE8EB] border-[#B3263E]/25 text-[#8C1C30]",
};

export function Message({
  tone = "info",
  title,
  children,
  className = "",
}: MessageProps) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-[18px] border px-4 py-3 text-[14px] font-medium leading-relaxed ${toneClasses[tone]} ${className}`}
    >
      {title ? <p className="mb-0.5 font-bold">{title}</p> : null}
      <div>{children}</div>
    </div>
  );
}
