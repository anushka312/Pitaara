"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BigButton } from "@/components/BigButton";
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
      <BigButton variant="secondary" onClick={handleLogout} disabled={loading}>
        {loading ? "Logging out..." : "Log out"}
      </BigButton>
    </div>
  );
}
