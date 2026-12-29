"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { Message } from "@/components/Message";
import { PitaaraLogoMark } from "@/components/PitaaraArt";
import { useI18n } from "@/components/I18nProvider";
import { createClient } from "@/lib/supabase/client";
import {
  isFirebaseGoogleConfigured,
  signInWithFirebaseGoogle,
} from "@/lib/firebase/client";
import { MIN_PASSWORD_LENGTH, friendlyAuthError } from "@/lib/auth/errors";

/**
 * Exact Login screen from pitaara-ui_(1).html:
 * 150x154 framed logo, Welcome back heading, Google button, Email, Password,
 * chunky Log in button, Forgot password? ghost, bottom Create an account white button.
 */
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
        body: JSON.stringify({ email, password, next: nextPath ?? undefined }),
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
          data.message ?? "Check your email for a confirmation link before logging in."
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
      if (isFirebaseGoogleConfigured()) {
        const idToken = await signInWithFirebaseGoogle();
        const res = await fetch("/api/auth/firebase-google", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id_token: idToken, next: nextPath ?? undefined }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          redirect_to?: string;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          setError(data.error ?? "Could not complete Google login. Please try again.");
          setGoogleLoading(false);
          return;
        }
        router.push(data.redirect_to ?? "/home");
        router.refresh();
        return;
      }

      const supabase = createClient();
      const callbackUrl = nextPath
        ? `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`
        : `${window.location.origin}/auth/callback`;
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: callbackUrl },
      });
      if (oauthError) {
        setError(friendlyAuthError(oauthError, "Could not start Google login."));
        setGoogleLoading(false);
      }
    } catch (err) {
      const code =
        err && typeof err === "object" && "code" in err
          ? String((err as { code?: unknown }).code)
          : "";
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        setGoogleLoading(false);
        return;
      }
      setError("Could not start Google login. Please check your Firebase or Supabase setup.");
      setGoogleLoading(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <main className="flex min-h-0 flex-1 flex-col justify-center gap-[18px] pt-4 pb-3">
        <div className="flex justify-center">
          <PitaaraLogoMark size="login" framed />
        </div>

        <div className="text-center">
          <h1 className="m-0 text-[28px] font-extrabold leading-[1.25] text-[#1F1A1D]">
            {mode === "signup" ? "Create your account" : "Welcome back"}
          </h1>
          <p className="mt-2 text-[15px] leading-[1.5] text-[#1F1A1D]/72">
            {mode === "signup"
              ? "Sign up to hear your family’s week"
              : "Log in to see what your family shared"}
          </p>
        </div>

        {error ? <Message tone="error">{error}</Message> : null}
        {info ? <Message tone="success">{info}</Message> : null}

        <form onSubmit={handleSubmit} className="flex flex-col gap-[12px]">
          <button
            type="button"
            disabled={loading || googleLoading}
            onClick={handleGoogleLogin}
            className="flex min-h-[52px] flex-none cursor-pointer items-center justify-center gap-2.5 rounded-[14px] border border-[#F1E6D6] bg-white px-5 text-[15px] font-semibold text-[#1F1A1D] disabled:opacity-55"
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

          <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[#1F1A1D]">
            {t.email}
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

          <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[#1F1A1D]">
            {t.password}
            <input
              type="password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              required
              minLength={mode === "signup" ? MIN_PASSWORD_LENGTH : undefined}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={
                mode === "signup" ? `At least ${MIN_PASSWORD_LENGTH} characters` : "••••••••"
              }
              className="pitaara-input h-[50px] px-[14px]"
            />
          </label>

          <BigButton type="submit" variant="primary" disabled={loading || googleLoading}>
            {loading
              ? mode === "signup"
                ? t.creatingAccount
                : t.loggingIn
              : mode === "signup"
              ? "Create account"
              : "Log in"}
          </BigButton>

          {mode === "login" ? (
            <Link href="/forgot-password" className="block">
              <BigButton variant="ghost" className="text-[#1F1A1D]">
                Forgot password?
              </BigButton>
            </Link>
          ) : null}
        </form>
      </main>

      <div className="flex flex-none flex-col gap-[10px] pt-3 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
        <BigButton
          variant="secondary"
          onClick={() => {
            setMode(mode === "login" ? "signup" : "login");
            setError(null);
            setInfo(null);
          }}
        >
          {mode === "login" ? "Create an account" : "Back to log in"}
        </BigButton>
        <a
          href="/demo"
          className="flex h-[44px] items-center justify-center rounded-[14px] text-[14px] font-semibold text-[#8E1D55] underline-offset-4 hover:underline"
        >
          Try demo account
        </a>
      </div>
    </div>
  );
}
