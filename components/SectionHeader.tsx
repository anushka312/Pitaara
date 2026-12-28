import type { ReactNode } from "react";

/**
 * Exact section heading bar from pitaara-ui_(1).html:
 * 8x18px vertical gradient pill (#FFC22E -> #FF5C8A) + 17px display label + optional right action.
 */
export function SectionHeader({
  title,
  action,
  className = "",
}: {
  title: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex items-center justify-between text-[13px] font-bold text-[#554D52] ${className}`}
    >
      <span className="d inline-flex items-center text-[17px] font-extrabold text-[#1F1A1D]">
        <span className="pitaara-section-bar" aria-hidden="true" />
        {title}
      </span>
      {action ? <span className="text-[#B8430A]">{action}</span> : null}
    </div>
  );
}
