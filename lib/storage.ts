import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Private Supabase Storage bucket for voice clips, photos, and translated audio.
 * Never make this bucket public — always serve files through short-lived signed URLs.
 */
export const MEDIA_BUCKET = "pitaara-media";
export const SIGNED_URL_TTL_SECONDS = 3600; // 1 hour

export async function uploadPrivateFile({
  path,
  buffer,
  contentType,
}: {
  path: string;
  buffer: Buffer;
  contentType: string;
}): Promise<{ path: string | null; error: string | null }> {
  try {
    const admin = createAdminClient();
    const { error } = await admin.storage
      .from(MEDIA_BUCKET)
      .upload(path, buffer, {
        contentType,
        upsert: true,
      });

    if (error) {
      console.error("Private storage upload error:", error.message);
      return { path: null, error: error.message };
    }

    return { path, error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Storage upload failed";
    console.error("Private storage upload error:", message);
    return { path: null, error: message };
  }
}

export async function downloadPrivateFile(
  path: string | null | undefined
): Promise<{ buffer: Buffer | null; contentType: string | null; error: string | null }> {
  if (!path) {
    return { buffer: null, contentType: null, error: "Missing storage path" };
  }
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.storage.from(MEDIA_BUCKET).download(path);
    if (error || !data) {
      const msg = error?.message || "Could not download file";
      console.error("Private storage download error:", msg);
      return { buffer: null, contentType: null, error: msg };
    }
    const arrayBuffer = await data.arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuffer),
      contentType: data.type || null,
      error: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Storage download failed";
    console.error("Private storage download error:", message);
    return { buffer: null, contentType: null, error: message };
  }
}

function publicDemoMediaUrl(path: string): string | null {
  if (!path.startsWith("demo/") || path.includes("..")) return null;
  return `/demo-media/${path.slice("demo/".length)}`;
}

export async function createSignedMediaUrl(
  path: string | null | undefined,
  expiresInSeconds = SIGNED_URL_TTL_SECONDS
): Promise<string | null> {
  if (!path) return null;
  const demoUrl = publicDemoMediaUrl(path);
  if (demoUrl) return demoUrl;
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.storage
      .from(MEDIA_BUCKET)
      .createSignedUrl(path, expiresInSeconds);

    if (error || !data?.signedUrl) {
      return null;
    }
    return data.signedUrl;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not sign media URL";
    console.error("Private storage sign URL error:", message);
    return null;
  }
}

export async function createSignedMediaUrls(
  paths: Array<string | null | undefined>,
  expiresInSeconds = SIGNED_URL_TTL_SECONDS
): Promise<Map<string, string>> {
  const uniquePaths = Array.from(
    new Set(paths.filter((p): p is string => typeof p === "string" && p.length > 0))
  );
  const urlMap = new Map<string, string>();
  if (uniquePaths.length === 0) return urlMap;

  const privatePaths: string[] = [];
  for (const p of uniquePaths) {
    const demoUrl = publicDemoMediaUrl(p);
    if (demoUrl) {
      urlMap.set(p, demoUrl);
    } else {
      privatePaths.push(p);
    }
  }
  if (privatePaths.length === 0) return urlMap;

  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from(MEDIA_BUCKET)
    .createSignedUrls(privatePaths, expiresInSeconds);

  if (error || !data) {
    return urlMap;
  }

  for (const item of data) {
    if (item.path && item.signedUrl) {
      urlMap.set(item.path, item.signedUrl);
    }
  }
  return urlMap;
}
