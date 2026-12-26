"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";
import { BigButton } from "@/components/BigButton";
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
    <main className="space-y-6">
      <div className="space-y-2">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
          Forgot password
        </h1>
        <p className="text-sm leading-relaxed text-muted">
          Enter the email you signed up with and we&apos;ll send you a link to
          choose a new password.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="pitaara-card space-y-4 rounded-3xl p-6">
        {error ? <Message tone="error">{error}</Message> : null}
        {notice ? <Message tone="success">{notice}</Message> : null}

        <div className="space-y-1.5">
          <label htmlFor="forgot-email" className="block text-sm font-medium text-ink">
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
            className="w-full rounded-2xl border border-line-strong bg-surface px-4 py-3 text-base text-ink placeholder:text-subtle"
          />
        </div>

        <BigButton type="submit" disabled={submitting}>
          {submitting ? "Sending link..." : "Send reset link"}
        </BigButton>

        <p className="text-center text-sm text-muted">
          Remembered it?{" "}
          <Link href="/login" className="font-semibold text-primary hover:underline">
            Back to log in
          </Link>
        </p>
      </form>
    </main>
  );
}
