import type { ReactNode } from "react";

type MessageTone = "info" | "success" | "error";

export interface MessageProps {
  tone?: MessageTone;
  title?: string;
  children: ReactNode;
  className?: string;
}

const toneClasses: Record<MessageTone, string> = {
  info: "bg-cream border-line-strong text-ink",
  success: "bg-success-soft border-success/25 text-success",
  error: "bg-danger-soft border-danger/25 text-[#8C1C30]",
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
      className={`animate-pitaara-slide-in rounded-[20px] border px-4 py-3.5 text-sm font-medium leading-relaxed ${toneClasses[tone]} ${className}`}
    >
      {title ? <p className="mb-0.5 font-bold">{title}</p> : null}
      <div>{children}</div>
    </div>
  );
}
