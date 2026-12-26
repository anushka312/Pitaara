export const MIN_PASSWORD_LENGTH = 8;

/**
 * Only allow relative in-app paths (blocks open redirects like https://... or //...).
 */
export function safeNextPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  return trimmed;
}

/**
 * Turns raw Supabase Auth error messages/codes into friendly, beginner-clear text.
 */
export function friendlyAuthError(
  error: { message?: string; code?: string } | null | undefined,
  fallback = "Something went wrong. Please try again."
): string {
  if (!error) return fallback;

  const code = (error.code ?? "").toLowerCase();
  const msg = (error.message ?? "").toLowerCase();

  if (
    code === "invalid_credentials" ||
    msg.includes("invalid login credentials")
  ) {
    return "Incorrect email or password. Please check and try again.";
  }

  if (
    code === "email_not_confirmed" ||
    msg.includes("email not confirmed")
  ) {
    return "Please confirm your email first — open the confirmation link we sent to your inbox.";
  }

  if (
    code === "user_already_exists" ||
    code === "email_exists" ||
    msg.includes("already registered") ||
    msg.includes("already exists")
  ) {
    return "This email is already registered. Try logging in or use Forgot password.";
  }

  if (
    code === "weak_password" ||
    msg.includes("password should be at least")
  ) {
    return `Please choose a password with at least ${MIN_PASSWORD_LENGTH} characters.`;
  }

  if (
    code === "same_password" ||
    msg.includes("different from the old password")
  ) {
    return "Your new password must be different from your current password.";
  }

  if (
    code === "validation_failed" ||
    msg.includes("unable to validate email") ||
    msg.includes("invalid email")
  ) {
    return "Please enter a valid email address.";
  }

  if (
    code === "over_email_send_rate_limit" ||
    code === "over_request_rate_limit" ||
    msg.includes("rate limit")
  ) {
    return "Too many attempts right now. Please wait a minute and try again.";
  }

  if (
    code === "otp_expired" ||
    msg.includes("expired") ||
    msg.includes("invalid token")
  ) {
    return "This link has expired or was already used. Please request a new one.";
  }

  return error.message || fallback;
}
