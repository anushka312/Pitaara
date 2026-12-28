import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeftIcon } from "@/components/Icons";

export const metadata: Metadata = {
  title: "App states",
};

const STATE_ROWS = [
  { title: "Writing it simply…", subtitle: "Loading", action: "" },
  { title: "Microphone is blocked", subtitle: "Allow it in settings", action: "Help" },
  { title: "Couldn’t hear you", subtitle: "Try a quieter spot", action: "Retry" },
  { title: "Check the meaning", subtitle: "Read before sending", action: "Check" },
  { title: "No internet", subtitle: "Your draft is kept", action: "Retry" },
  { title: "The box is empty", subtitle: "Be the first", action: "Record" },
  { title: "Link doesn’t work", subtitle: "Ask for a new invite", action: "Home" },
  { title: "Moment sent", subtitle: "They can hear it now", action: "Done" },
];

/**
 * Exact States screen from pitaara-ui_(1).html.
 */
export default function StatesPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-[72px] flex-none items-center gap-3">
        <Link
          href="/settings"
          aria-label="Back"
          className="flex h-[44px] w-[44px] flex-none items-center justify-center rounded-full border border-[#F1E6D6] bg-white text-[#1F1A1D]"
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </Link>
        <h1 className="m-0 flex-1 text-[18px] font-extrabold text-[#1F1A1D]">
          App states
        </h1>
      </header>

      <main className="flex min-h-0 flex-1 flex-col justify-center gap-3 pt-1 pb-6">
        <div className="pitaara-card overflow-hidden">
          {STATE_ROWS.map((row, idx) => (
            <div
              key={row.title}
              className={`flex min-h-[68px] items-center gap-3 px-[14px] ${
                idx > 0 ? "border-t border-[#F1E6D6]" : ""
              }`}
            >
              <div className="flex-1 leading-[1.45]">
                <div className="font-semibold text-[#1F1A1D]">{row.title}</div>
                <div className="text-[13px] text-[#554D52]">{row.subtitle}</div>
              </div>
              {row.action ? (
                <span className="text-[13px] font-bold text-[#B8430A]">
                  {row.action}
                </span>
              ) : null}
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
