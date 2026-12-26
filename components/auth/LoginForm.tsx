"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { Message } from "@/components/Message";
import { MIN_PASSWORD_LENGTH, friendlyAuthError } from "@/lib/auth/errors";
import { createClient } from "@/lib/supabase/client";

type AuthMode = "login" | "signup";

export function LoginForm({
  initialError,
  nextPath,
}: {
  initialError?: string | null;
  nextPath?: string | null;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (mode === "signup" && password.length < MIN_PASSWORD_LENGTH) {
      setError(`Please choose a password with at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }

    setSubmitting(true);
    try {
      const endpoint =
        mode === "login" ? "/api/auth/login" : "/api/auth/signup";
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          next: nextPath ?? undefined,
        }),
      });

      const data = (await response.json()) as {
        error?: string;
        message?: string;
        needs_confirmation?: boolean;
        redirect_to?: string;
      };

      if (!response.ok) {
        setError(data.error ?? "Something went wrong. Please try again.");
        return;
      }

      if (data.needs_confirmation) {
        setNotice(
          data.message ??
            "Check your inbox for a confirmation link before logging in."
        );
        setPassword("");
        return;
      }

      router.push(data.redirect_to ?? "/home");
      router.refresh();
    } catch {
      setError("Could not reach the server. Please check your connection.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleLogin() {
    setError(null);
    setNotice(null);
    setGoogleLoading(true);
    try {
      const supabase = createClient();
      const callbackUrl = nextPath
        ? `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`
        : `${window.location.origin}/auth/callback`;

      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl,
        },
      });

      if (oauthError) {
        setError(friendlyAuthError(oauthError, "Could not start Google sign-in."));
        setGoogleLoading(false);
      }
    } catch {
      setError("Could not start Google sign-in. Please check your Supabase setup.");
      setGoogleLoading(false);
    }
  }

  return (
    <div className="pitaara-card space-y-5 rounded-3xl p-6">
      <div
        role="tablist"
        aria-label="Account mode"
        className="grid grid-cols-2 rounded-2xl bg-surface-muted p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "login"}
          onClick={() => {
            setMode("login");
            setError(null);
            setNotice(null);
          }}
          className={`rounded-xl py-2.5 text-sm font-semibold transition-colors ${
            mode === "login"
              ? "bg-surface text-ink shadow-xs"
              : "text-muted hover:text-ink"
          }`}
        >
          Log in
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "signup"}
          onClick={() => {
            setMode("signup");
            setError(null);
            setNotice(null);
          }}
          className={`rounded-xl py-2.5 text-sm font-semibold transition-colors ${
            mode === "signup"
              ? "bg-surface text-ink shadow-xs"
              : "text-muted hover:text-ink"
          }`}
        >
          Sign up
        </button>
      </div>

      {error ? <Message tone="error">{error}</Message> : null}
      {notice ? <Message tone="success">{notice}</Message> : null}

      <BigButton
        variant="secondary"
        onClick={handleGoogleLogin}
        disabled={googleLoading || submitting}
      >
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M21 12.2c0-.7-.1-1.3-.2-2H12v3.8h5a4.3 4.3 0 0 1-1.9 2.8v2.3h3c1.8-1.6 2.9-4 2.9-6.9Z" />
          <path d="M12 21.5c2.6 0 4.8-.9 6.4-2.4l-3-2.3c-.9.6-2 .9-3.4.9-2.6 0-4.8-1.8-5.6-4.2H3.3v2.4A9.5 9.5 0 0 0 12 21.5Z" />
          <path d="M6.4 13.5A5.7 5.7 0 0 1 6.1 12c0-.5.1-1 .3-1.5V8.1H3.3a9.5 9.5 0 0 0 0 7.8l3.1-2.4Z" />
          <path d="M12 6.3c1.4 0 2.7.5 3.7 1.4l2.7-2.7A9.4 9.4 0 0 0 12 2.5 9.5 9.5 0 0 0 3.3 8.1l3.1 2.4C7.2 8.1 9.4 6.3 12 6.3Z" />
        </svg>
        {googleLoading ? "Opening Google..." : "Continue with Google"}
      </BigButton>

      <div className="flex items-center gap-3 text-xs font-medium uppercase tracking-wide text-subtle">
        <span className="h-px flex-1 bg-line" />
        <span>or with email</span>
        <span className="h-px flex-1 bg-line" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="auth-email" className="block text-sm font-medium text-ink">
            Email
          </label>
          <input
            id="auth-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-2xl border border-line-strong bg-surface px-4 py-3 text-base text-ink placeholder:text-subtle"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="auth-password"
              className="block text-sm font-medium text-ink"
            >
              Password
            </label>
            {mode === "login" ? (
              <Link
                href="/forgot-password"
                className="text-xs font-semibold text-primary hover:underline"
              >
                Forgot password?
              </Link>
            ) : (
              <span className="text-xs text-subtle">Min {MIN_PASSWORD_LENGTH} characters</span>
            )}
          </div>
          <input
            id="auth-password"
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            required
            minLength={mode === "signup" ? MIN_PASSWORD_LENGTH : undefined}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="••••••••"
            className="w-full rounded-2xl border border-line-strong bg-surface px-4 py-3 text-base text-ink placeholder:text-subtle"
          />
        </div>

        <BigButton type="submit" disabled={submitting || googleLoading}>
          {submitting
            ? mode === "login"
              ? "Logging in..."
              : "Creating account..."
            : mode === "login"
              ? "Log in"
              : "Create account"}
        </BigButton>
      </form>
    </div>
  );
}
