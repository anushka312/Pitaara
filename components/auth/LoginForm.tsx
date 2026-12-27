"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { PlayIcon } from "@/components/Icons";
import { Message } from "@/components/Message";
import { useI18n } from "@/components/I18nProvider";
import { createClient } from "@/lib/supabase/client";
import { MIN_PASSWORD_LENGTH, friendlyAuthError } from "@/lib/auth/errors";

export function LoginForm({
  initialMode = "login",
  initialError,
  nextPath,
}: {
  initialMode?: "login" | "signup";
  initialError?: string | null;
  nextPath?: string | null;
}) {
  const router = useRouter();
  const { t } = useI18n();
  const [mode, setMode] = useState<"login" | "signup">(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [info, setInfo] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);

    try {
      const endpoint = mode === "signup" ? "/api/auth/signup" : "/api/auth/login";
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
        setError(data.error ?? t.errorGeneric);
        return;
      }

      if (data.needs_confirmation) {
        setInfo(
          data.message ??
            "Check your email for a confirmation link before logging in."
        );
        return;
      }

      router.push(data.redirect_to ?? "/home");
      router.refresh();
    } catch {
      setError("Could not reach the server. Please check your internet connection.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    setError(null);
    setInfo(null);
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
        setError(friendlyAuthError(oauthError, "Could not start Google login."));
        setGoogleLoading(false);
      }
    } catch {
      setError("Could not start Google login. Please check your Supabase setup.");
      setGoogleLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      {error ? <Message tone="error">{error}</Message> : null}
      {info ? <Message tone="success">{info}</Message> : null}

      <div className="pitaara-card animate-pitaara-fade-up rounded-[30px] p-5 sm:p-6">
        {/* Sliding segmented control */}
        <div className="relative mb-6 grid grid-cols-2 rounded-2xl bg-surface-muted p-1">
          <span
            aria-hidden="true"
            className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-[14px] bg-white shadow-[0_2px_8px_rgba(34,20,26,0.09)] transition-transform duration-250 ease-out ${
              mode === "signup" ? "translate-x-full" : "translate-x-0"
            }`}
          />
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
              setInfo(null);
            }}
            className={`relative z-10 min-h-[42px] cursor-pointer rounded-[14px] text-sm font-bold capitalize transition-colors ${
              mode === "login" ? "text-plum" : "text-muted hover:text-ink"
            }`}
          >
            {t.login}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError(null);
              setInfo(null);
            }}
            className={`relative z-10 min-h-[42px] cursor-pointer rounded-[14px] text-sm font-bold capitalize transition-colors ${
              mode === "signup" ? "text-plum" : "text-muted hover:text-ink"
            }`}
          >
            {t.signUp}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="auth-email"
              className="block text-[13px] font-bold tracking-tight text-ink"
            >
              {t.email}
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@example.com"
              className="pitaara-input h-12 w-full rounded-2xl px-4 text-[15px]"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="auth-password"
                className="block text-[13px] font-bold tracking-tight text-ink"
              >
                {t.password}
              </label>
              {mode === "login" ? (
                <Link
                  href="/forgot-password"
                  className="text-xs font-bold text-plum hover:underline underline-offset-4"
                >
                  {t.forgotPassword}
                </Link>
              ) : null}
            </div>
            <input
              id="auth-password"
              type="password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              required
              minLength={mode === "signup" ? MIN_PASSWORD_LENGTH : undefined}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={
                mode === "signup"
                  ? `At least ${MIN_PASSWORD_LENGTH} characters`
                  : "••••••••"
              }
              className="pitaara-input h-12 w-full rounded-2xl px-4 text-[15px]"
            />
          </div>

          <BigButton
            type="submit"
            variant="primary"
            disabled={loading || googleLoading}
            className="mt-2 capitalize"
          >
            {loading
              ? mode === "signup"
                ? t.creatingAccount
                : t.loggingIn
              : mode === "signup"
              ? t.signUp
              : t.login}
          </BigButton>

          <div className="flex items-center gap-3 py-1">
            <span className="h-px flex-1 bg-line-strong" />
            <span className="text-[11px] font-bold uppercase tracking-widest text-subtle">
              {t.or}
            </span>
            <span className="h-px flex-1 bg-line-strong" />
          </div>

          <button
            type="button"
            disabled={loading || googleLoading}
            onClick={handleGoogleLogin}
            className="flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl border border-line-strong bg-white px-4 text-[14.5px] font-bold text-ink shadow-[0_2px_8px_-3px_rgba(34,20,26,0.08)] transition-all hover:bg-surface-warm hover:border-ink/25 active:scale-[0.98] disabled:opacity-55"
          >
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84Z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
              />
            </svg>
            {googleLoading
              ? t.loading
              : mode === "signup"
              ? t.signUpWithGoogle
              : t.loginWithGoogle}
          </button>
        </form>
      </div>

      <div className="flex justify-center">
        <Link
          href="/?replay=1"
          className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white/70 px-4 py-2 text-xs font-bold text-plum shadow-xs transition hover:bg-white hover:border-plum/30"
        >
          <PlayIcon className="h-3 w-3" />
          <span>Watch opening animation</span>
        </Link>
      </div>
    </div>
  );
}
