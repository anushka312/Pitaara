import type { ReactNode } from "react";

type MessageTone = "info" | "success" | "error";

export interface MessageProps {
  tone?: MessageTone;
  title?: string;
  children: ReactNode;
  className?: string;
}

const toneClasses: Record<MessageTone, string> = {
  info: "bg-accent-soft border-line-strong text-ink",
  success: "bg-success-soft border-success/30 text-success",
  error: "bg-danger-soft border-danger/30 text-danger",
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
      className={`rounded-2xl border px-4 py-3.5 text-sm leading-relaxed ${toneClasses[tone]} ${className}`}
    >
      {title ? <p className="mb-1 font-semibold">{title}</p> : null}
      <div>{children}</div>
    </div>
  );
}
