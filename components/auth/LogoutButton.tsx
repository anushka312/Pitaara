"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOutIcon } from "@/components/Icons";
import { Message } from "@/components/Message";

export function LogoutButton() {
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

  return (
    <div className="space-y-3">
      {error ? <Message tone="error">{error}</Message> : null}
      <button
        type="button"
        onClick={handleLogout}
        disabled={loading}
        className="flex h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-[17px] border border-danger/25 bg-danger-soft px-5 text-[15px] font-bold text-[#8C1C30] transition-opacity hover:opacity-90 disabled:opacity-55"
      >
        <LogOutIcon className="h-4 w-4" />
        <span>{loading ? "Logging out..." : "Log out"}</span>
      </button>
    </div>
  );
}
