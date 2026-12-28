"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { Message } from "@/components/Message";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/errors";

export function ResetPasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Please choose a password with at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match. Please type the same password twice.");
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, confirmPassword }),
      });
      const data = (await response.json()) as {
        error?: string;
        message?: string;
        redirect_to?: string;
      };
      if (!response.ok) {
        setError(data.error ?? "Could not update your password.");
        return;
      }
      setNotice(data.message ?? "Your password has been updated.");
      setTimeout(() => {
        router.push(data.redirect_to ?? "/home");
        router.refresh();
      }, 900);
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {error ? <Message tone="error">{error}</Message> : null}
      {notice ? <Message tone="success">{notice}</Message> : null}

      <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[#1F1A1D]">
        New password
        <input
          type="password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="At least 8 characters"
          className="pitaara-input h-[50px] px-[14px]"
        />
      </label>

      <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[#1F1A1D]">
        Confirm new password
        <input
          type="password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          placeholder="Repeat your new password"
          className="pitaara-input h-[50px] px-[14px]"
        />
      </label>

      <BigButton type="submit" disabled={submitting} className="mt-2">
        {submitting ? "Updating password…" : "Update password"}
      </BigButton>
    </form>
  );
}
