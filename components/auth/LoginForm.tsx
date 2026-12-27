"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Message } from "@/components/Message";
import { PitaaraLogo } from "@/components/PitaaraArt";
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

      {/* Stable upright plum card (no tilt/focus-jump issues) */}
      <div className="rounded-[34px] bg-plum px-6 pt-7 pb-8 text-white shadow-[0_14px_30px_-10px_rgba(160,33,95,0.38)]">
        <div className="mb-4 flex items-center justify-between">
          <PitaaraLogo color="#FFFFFF" micColor="#FFFFFF" size="md" />
        </div>

        {/* login | sign up pill toggle */}
        <div className="mb-6 flex rounded-full bg-[#D9D9D9] p-1">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
              setInfo(null);
            }}
            className={`min-h-[42px] flex-1 rounded-full text-base font-bold transition-colors ${
              mode === "login"
                ? "bg-white text-plum shadow-sm"
                : "text-ink/70 hover:text-ink"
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
            className={`min-h-[42px] flex-1 rounded-full text-base font-bold transition-colors ${
              mode === "signup"
                ? "bg-white text-plum shadow-sm"
                : "text-ink/70 hover:text-ink"
            }`}
          >
            {t.signUp}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="auth-email" className="block text-base font-bold text-white">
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
              className="h-12 w-full rounded-xl bg-white px-4 text-base text-ink placeholder:text-subtle"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="auth-password" className="block text-base font-bold text-white">
                {t.password}
              </label>
              {mode === "login" ? (
                <Link
                  href="/forgot-password"
                  className="text-xs font-semibold text-white/90 underline underline-offset-2 hover:text-white"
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
                mode === "signup" ? `At least ${MIN_PASSWORD_LENGTH} characters` : "••••••••"
              }
              className="h-12 w-full rounded-xl bg-white px-4 text-base text-ink placeholder:text-subtle"
            />
          </div>

          <button
            type="submit"
            disabled={loading || googleLoading}
            className="mt-2 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-marigold px-4 text-base font-bold text-ink shadow-sm transition hover:brightness-95 active:scale-[0.98] disabled:opacity-60"
          >
            {loading
              ? mode === "signup"
                ? t.creatingAccount
                : t.loggingIn
              : mode === "signup"
              ? t.signUp
              : t.login}
          </button>

          <p className="py-1 text-center text-sm font-bold text-white">{t.or}</p>

          <button
            type="button"
            disabled={loading || googleLoading}
            onClick={handleGoogleLogin}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-white px-4 text-base font-bold text-ink shadow-sm transition hover:bg-cream active:scale-[0.98] disabled:opacity-60"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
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

      <p className="text-center">
        <Link
          href="/?replay=1"
          className="text-xs font-bold text-plum underline underline-offset-4 hover:opacity-80"
        >
          Watch opening animation
        </Link>
      </p>
    </div>
  );
}
