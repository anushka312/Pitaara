"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function DemoModeBanner() {
  const router = useRouter();
  const [exiting, setExiting] = useState(false);

  async function handleExitDemo() {
    if (exiting) return;
    setExiting(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  return (
    <div className="mx-4 mt-3 mb-1 flex items-center justify-between gap-3 rounded-[16px] border border-[#ECE5DC] bg-[#FEFACA] px-3.5 py-2.5">
      <div className="min-w-0">
        <p className="m-0 text-[12px] font-bold uppercase tracking-wide text-[#8E1D55]">
          Demo mode
        </p>
        <p className="m-0 truncate text-[12px] text-[#6E5F63]">
          Viewing Ananya&apos;s sample account
        </p>
      </div>
      <button
        type="button"
        disabled={exiting}
        onClick={handleExitDemo}
        className="flex-none cursor-pointer rounded-[12px] bg-[#8E1D55] px-3 py-1.5 text-[12px] font-semibold text-white transition-opacity disabled:opacity-60"
      >
        {exiting ? "Exiting..." : "Exit to use real Pitaara"}
      </button>
    </div>
  );
}
