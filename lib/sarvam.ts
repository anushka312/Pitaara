import "server-only";

/**
 * Server-only Sarvam AI client configuration.
 * Never import this file from a Client Component.
 */
export function getSarvamApiKey(): string {
  const apiKey = process.env.SARVAM_API_KEY;
  if (!apiKey) {
    throw new Error("Missing SARVAM_API_KEY environment variable");
  }
  return apiKey;
}

export const SARVAM_API_BASE_URL = "https://api.sarvam.ai";

export function createSarvamHeaders(): HeadersInit {
  return {
    "api-subscription-key": getSarvamApiKey(),
    "Content-Type": "application/json",
  };
}
