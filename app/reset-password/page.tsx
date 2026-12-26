import type { Metadata } from "next";
import Link from "next/link";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { Message } from "@/components/Message";
import { getAuthenticatedContext } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Reset password",
};

export default async function ResetPasswordPage() {
  const { user } = await getAuthenticatedContext();

  return (
    <main className="space-y-6">
      <div className="space-y-2">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
          Reset password
        </h1>
        <p className="text-sm leading-relaxed text-muted">
          Choose a new password with at least 8 characters.
        </p>
      </div>

      {user ? (
        <ResetPasswordForm />
      ) : (
        <div className="pitaara-card space-y-4 rounded-3xl p-6">
          <Message tone="error" title="Reset link needed">
            Please open the password reset link from your email, or request a
            new one if it expired.
          </Message>
          <Link
            href="/forgot-password"
            className="inline-block text-sm font-semibold text-primary hover:underline"
          >
            Request a new reset link
          </Link>
        </div>
      )}
    </main>
  );
}
