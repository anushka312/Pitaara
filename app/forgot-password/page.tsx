"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { ChevronLeftIcon } from "@/components/Icons";
import { Message } from "@/components/Message";

/**
 * Exact Forgot password screen from pitaara-ui_(1).html.
 */
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await response.json()) as { error?: string; message?: string };
      if (!response.ok) {
        setError(data.error ?? "Could not send a reset email. Please try again.");
        return;
      }
      setNotice(
        data.message ?? "If an account exists for that email, we sent a password reset link."
      );
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-[72px] flex-none items-center gap-3">
        <Link
          href="/login"
          aria-label="Back"
          className="flex h-[44px] w-[44px] flex-none items-center justify-center rounded-full border border-[#F1E6D6] bg-white text-[#1F1A1D]"
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </Link>
        <h1 className="m-0 flex-1 text-[18px] font-extrabold text-[#1F1A1D]">
          Reset password
        </h1>
      </header>

      <main className="flex min-h-0 flex-1 flex-col justify-center gap-6 pb-8">
        <div className="text-center">
          <h1 className="m-0 text-[28px] font-extrabold leading-[1.25] text-[#1F1A1D]">
            Forgot your password?
          </h1>
          <p className="mt-2 text-[15px] leading-[1.5] text-[#1F1A1D]/72">
            Enter your email and we’ll send a reset link.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-6">
          {error ? <Message tone="error">{error}</Message> : null}
          {notice ? <Message tone="success">{notice}</Message> : null}

          <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[#1F1A1D]">
            Email
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              className="pitaara-input h-[50px] px-[14px]"
            />
          </label>

          <BigButton type="submit" disabled={submitting}>
            {submitting ? "Sending link…" : "Send reset link"}
          </BigButton>
        </form>
      </main>
    </div>
  );
}
