/**
 * Cross-browser share helper: opens the native share sheet (WhatsApp, SMS, etc.)
 * on supported devices and falls back to copying the URL to the clipboard.
 */
export async function shareOrCopyInvite({
  title,
  text,
  url,
}: {
  title: string;
  text: string;
  url: string;
}): Promise<"shared" | "copied" | "failed"> {
  if (typeof window === "undefined") return "failed";

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title, text, url });
      return "shared";
    } catch (err) {
      // If user dismissed the share sheet, treat gracefully without overwriting clipboard.
      if (
        err &&
        typeof err === "object" &&
        "name" in err &&
        (err as { name?: string }).name === "AbortError"
      ) {
        return "failed";
      }
      // Otherwise fall through to clipboard copy.
    }
  }

  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(url);
      return "copied";
    } catch {
      // Fall through
    }
  }

  return "failed";
}
