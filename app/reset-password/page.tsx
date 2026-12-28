import type { Metadata } from "next";
import Link from "next/link";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { ChevronLeftIcon } from "@/components/Icons";
import { Message } from "@/components/Message";
import { getAuthenticatedContext } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Reset password",
};

export default async function ResetPasswordPage() {
  const { user } = await getAuthenticatedContext();

  return (
    <main className="space-y-6 pt-2 animate-pitaara-slide-in">
      <div className="space-y-4">
        <Link
          href="/login"
          aria-label="Back to login"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface text-ink hover:border-line-strong"
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </Link>
        <div className="space-y-1">
          <h1 className="font-title text-[26px] font-bold tracking-[-0.025em] text-ink">
            Reset password
          </h1>
          <p className="text-sm leading-relaxed text-muted">
            Choose a new password with at least 8 characters.
          </p>
        </div>
      </div>

      {user ? (
        <ResetPasswordForm />
      ) : (
        <div className="pitaara-card space-y-4 p-5">
          <Message tone="error" title="Reset link needed">
            Please open the password reset link from your email, or request a
            new one if it expired.
          </Message>
          <Link
            href="/forgot-password"
            className="inline-block text-sm font-bold text-plum hover:underline underline-offset-4"
          >
            Request a new reset link
          </Link>
        </div>
      )}
    </main>
  );
}
