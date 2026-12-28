"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Message } from "@/components/Message";

/**
 * Matches the "Log out ›" row inside Settings grouped card in pitaara-ui_(1).html.
 */
export function LogoutButton({ asRow = false }: { asRow?: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogout() {
    setError(null);
    setLoading(true);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) {
        const data = (await response.json()) as { error?: string };
        setError(data.error ?? "Could not log out. Please try again.");
        return;
      }
      router.push("/login");
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (asRow) {
    return (
      <>
        {error ? (
          <div className="px-[14px] pt-2">
            <Message tone="error">{error}</Message>
          </div>
        ) : null}
        <button
          type="button"
          onClick={handleLogout}
          disabled={loading}
          className="flex min-h-[68px] w-full cursor-pointer items-center gap-3 border-t border-[#F1E6D6] bg-white px-[14px] text-left disabled:opacity-55"
        >
          <div className="flex-1 leading-[1.45]">
            <div className="font-semibold text-[#1F1A1D]">
              {loading ? "Logging out…" : "Log out"}
            </div>
          </div>
          <span aria-hidden="true" className="text-[20px] text-[#9A9195]">
            ›
          </span>
        </button>
      </>
    );
  }

  return (
    <div className="space-y-3">
      {error ? <Message tone="error">{error}</Message> : null}
      <button
        type="button"
        onClick={handleLogout}
        disabled={loading}
        className="flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-[14px] border border-[#F1E6D6] bg-white px-5 text-[15px] font-semibold text-[#B3263E] disabled:opacity-55"
      >
        {loading ? "Logging out…" : "Log out"}
      </button>
    </div>
  );
}
