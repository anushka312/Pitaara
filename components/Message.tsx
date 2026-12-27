import type { ReactNode } from "react";

type MessageTone = "info" | "success" | "error";

export interface MessageProps {
  tone?: MessageTone;
  title?: string;
  children: ReactNode;
  className?: string;
}

const toneClasses: Record<MessageTone, string> = {
  info: "bg-accent-soft/85 border-[#EBB54A]/40 text-[#5B3900]",
  success: "bg-success-soft border-success/25 text-success",
  error: "bg-danger-soft border-danger/25 text-[#9F1239]",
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
      className={`animate-pitaara-fade-up rounded-2xl border px-4 py-3 text-[13.5px] font-medium leading-relaxed shadow-[0_2px_8px_-4px_rgba(34,20,26,0.08)] ${toneClasses[tone]} ${className}`}
    >
      {title ? <p className="mb-0.5 font-bold">{title}</p> : null}
      <div>{children}</div>
    </div>
  );
}
