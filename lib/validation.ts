/**
 * Shared input validation helpers for API routes (no secrets, safe anywhere).
 */

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const USERNAME_PATTERN = /^[a-z0-9_]{3,30}$/;

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export const ALLOWED_IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "gif"]);

export const ALLOWED_AUDIO_EXTENSIONS = new Set([
  "wav",
  "mp3",
  "aac",
  "aiff",
  "ogg",
  "opus",
  "flac",
  "mp4",
  "m4a",
  "amr",
  "wma",
  "webm",
]);

export function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value.trim());
}

export function isValidUsername(value: unknown): value is string {
  return typeof value === "string" && USERNAME_PATTERN.test(value.trim().toLowerCase());
}

export function isValidAudioFile(file: File): boolean {
  if (
    file.type &&
    (file.type.startsWith("audio/") ||
      file.type === "video/webm" ||
      file.type === "video/mp4")
  ) {
    return true;
  }
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return ALLOWED_AUDIO_EXTENSIONS.has(ext);
}

export function getSafeAudioExtension(file: File): string {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (ALLOWED_AUDIO_EXTENSIONS.has(ext)) return ext;
  if (file.type.includes("webm")) return "webm";
  if (file.type.includes("mpeg") || file.type.includes("mp3")) return "mp3";
  if (file.type.includes("wav")) return "wav";
  if (file.type.includes("mp4") || file.type.includes("m4a")) return "m4a";
  if (file.type.includes("ogg")) return "ogg";
  return "webm";
}

export function isValidImageFile(file: File): boolean {
  if (file.type && ALLOWED_IMAGE_TYPES.has(file.type)) {
    return true;
  }
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return ALLOWED_IMAGE_EXTENSIONS.has(ext);
}

export function getSafeImageExtension(file: File): string {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (ALLOWED_IMAGE_EXTENSIONS.has(ext)) return ext === "jpeg" ? "jpg" : ext;
  if (file.type === "image/png") return "png";
  if (file.type === "image/webp") return "webp";
  if (file.type === "image/gif") return "gif";
  return "jpg";
}

/**
 * Ensures a caller-supplied storage path stays strictly inside an expected prefix
 * and contains no path traversal segments.
 */
export function isSafeStoragePath(path: string, requiredPrefix: string): boolean {
  if (!path || path.length > 512) return false;
  if (path.startsWith("/") || path.includes("\\") || path.includes("..")) {
    return false;
  }
  if (!path.startsWith(requiredPrefix)) return false;
  return true;
}
