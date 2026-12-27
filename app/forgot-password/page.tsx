"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { ChevronLeftIcon } from "@/components/Icons";
import { Message } from "@/components/Message";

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

      const data = (await response.json()) as {
        error?: string;
        message?: string;
      };

      if (!response.ok) {
        setError(data.error ?? "Could not send a reset email. Please try again.");
        return;
      }

      setNotice(
        data.message ??
          "If an account exists for that email, we sent a password reset link."
      );
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="space-y-6 pt-2 animate-pitaara-fade-up">
      <div className="space-y-4">
        <Link
          href="/login"
          aria-label="Back to login"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-white text-ink shadow-xs transition hover:border-plum/30 hover:text-plum active:scale-95"
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </Link>
        <div className="space-y-1.5">
          <h1 className="font-title text-[2rem] font-extrabold tracking-[-0.03em] text-ink">
            Forgot password
          </h1>
          <p className="text-sm font-medium leading-relaxed text-muted">
            Enter the email you signed up with and we&apos;ll send you a link to
            choose a new password.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="pitaara-card space-y-4 rounded-[30px] p-6">
        {error ? <Message tone="error">{error}</Message> : null}
        {notice ? <Message tone="success">{notice}</Message> : null}

        <div className="space-y-1.5">
          <label htmlFor="forgot-email" className="block text-[13px] font-bold text-ink">
            Email
          </label>
          <input
            id="forgot-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            className="pitaara-input h-12 w-full rounded-2xl px-4 text-[15px]"
          />
        </div>

        <BigButton type="submit" disabled={submitting}>
          {submitting ? "Sending link..." : "Send reset link"}
        </BigButton>

        <p className="pt-1 text-center text-sm font-medium text-muted">
          Remembered it?{" "}
          <Link href="/login" className="font-bold text-plum hover:underline underline-offset-4">
            Back to log in
          </Link>
        </p>
      </form>
    </main>
  );
}
