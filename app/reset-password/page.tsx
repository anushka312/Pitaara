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
            Choose a new password
          </h1>
          <p className="mt-2 text-[15px] leading-[1.5] text-[#1F1A1D]/72">
            Use at least 8 characters.
          </p>
        </div>

        {user ? (
          <ResetPasswordForm />
        ) : (
          <div className="pitaara-card space-y-4 p-5">
            <Message tone="error" title="Link doesn’t work">
              Please open the password reset link from your email, or request a
              new one if it expired.
            </Message>
            <Link
              href="/forgot-password"
              className="inline-block text-[14px] font-bold text-[#B8430A]"
            >
              Request a new reset link
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}
