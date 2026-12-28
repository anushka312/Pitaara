"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BigButton } from "@/components/BigButton";
import { Message } from "@/components/Message";

export function JoinCircleClient({ inviteCode }: { inviteCode: string }) {
  const router = useRouter();
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleJoin() {
    setError(null);
    setJoining(true);
    try {
      const response = await fetch("/api/circles/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invite_code: inviteCode }),
      });

      const data = (await response.json()) as {
        error?: string;
        circle?: { id: string };
      };

      if (!response.ok || !data.circle) {
        setError(data.error ?? "Could not join this circle.");
        return;
      }

      router.push(`/chat/${data.circle.id}`);
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {error ? <Message tone="error">{error}</Message> : null}
      <BigButton onClick={handleJoin} disabled={joining}>
        {joining ? "Joining…" : "Join family"}
      </BigButton>
    </div>
  );
}
