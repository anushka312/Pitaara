import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  REPO_ROOT,
  createTestRunner,
  loadEnvLocal,
  loadTsModule,
} from "./_helpers.mjs";

loadEnvLocal();
const validation = loadTsModule("lib/validation.ts");

const { test, skip, finish } = createTestRunner("Stage 4: Posts, Storage Security & Saves");

const circleId = "550e8400-e29b-41d4-a716-446655440000";
const userId = "660e8400-e29b-41d4-a716-446655440001";
const otherUserId = "770e8400-e29b-41d4-a716-446655440002";

await test("blocks cross-user storage paths and traversal attacks", () => {
  const prefix = `posts/${circleId}/${userId}/`;
  assert.equal(validation.isSafeStoragePath(`${prefix}clip.webm`, prefix), true);
  assert.equal(validation.isSafeStoragePath(`posts/${circleId}/${otherUserId}/clip.webm`, prefix), false);
  assert.equal(validation.isSafeStoragePath(`${prefix}../${otherUserId}/clip.webm`, prefix), false);
  assert.equal(validation.isSafeStoragePath(`/${prefix}clip.webm`, prefix), false);
  assert.equal(validation.isSafeStoragePath(`translations/abc/hi.mp3`, prefix), false);
  assert.equal(validation.isSafeStoragePath(`${prefix}a\\..\\b.webm`, prefix), false);
});

await test("validates audio and image file types and extensions", () => {
  assert.equal(validation.isValidAudioFile(new File(["x"], "voice.webm", { type: "audio/webm" })), true);
  assert.equal(validation.isValidAudioFile(new File(["x"], "voice.m4a", { type: "" })), true);
  assert.equal(validation.isValidAudioFile(new File(["x"], "script.sh", { type: "text/plain" })), false);
  assert.equal(validation.getSafeAudioExtension(new File(["x"], "voice.ogg", { type: "audio/ogg" })), "ogg");

  assert.equal(validation.isValidImageFile(new File(["x"], "photo.png", { type: "image/png" })), true);
  assert.equal(validation.isValidImageFile(new File(["x"], "photo.svg", { type: "image/svg+xml" })), false);
  assert.equal(validation.getSafeImageExtension(new File(["x"], "pic.jpeg", { type: "image/jpeg" })), "jpg");
});

await test("posts, share, and saves routes enforce auth, draft-first, and release checks", () => {
  const postsSrc = fs.readFileSync(path.join(REPO_ROOT, "app/api/posts/route.ts"), "utf8");
  const shareSrc = fs.readFileSync(path.join(REPO_ROOT, "app/api/posts/[id]/share/route.ts"), "utf8");
  const savesSrc = fs.readFileSync(path.join(REPO_ROOT, "app/api/saves/route.ts"), "utf8");

  assert.match(postsSrc, /isSafeStoragePath/);
  assert.match(postsSrc, /status:\s*"draft"/);
  assert.match(postsSrc, /isPostReleased/);
  assert.match(shareSrc, /getNextReleaseAt/);
  assert.match(savesSrc, /isPostReleased/);
  assert.match(savesSrc, /isValidUuid/);
});

await test("schema.sql enables RLS on all 6 tables and creates private pitaara-media bucket", () => {
  const sql = fs.readFileSync(path.join(REPO_ROOT, "supabase/schema.sql"), "utf8");
  for (const table of ["users", "circles", "circle_members", "posts", "translations", "saves"]) {
    assert.match(
      sql,
      new RegExp(`alter table public\\.${table} enable row level security;`, "i"),
      `Missing RLS on ${table}`
    );
  }
  assert.match(sql, /values\s*\('pitaara-media',\s*'pitaara-media',\s*false\)/i);
  assert.match(sql, /and status = 'draft'/i);
});

const baseUrl = process.env.TEST_BASE_URL;
if (baseUrl) {
  await test(`LIVE HTTP: unauthenticated GET ${baseUrl}/api/posts returns 401`, async () => {
    const res = await fetch(`${baseUrl}/api/posts`);
    assert.equal(res.status, 401);
  });
  await test(`LIVE HTTP: unauthenticated GET ${baseUrl}/api/saves returns 401`, async () => {
    const res = await fetch(`${baseUrl}/api/saves`);
    assert.equal(res.status, 401);
  });
} else {
  skip("LIVE HTTP draft -> edit -> share -> reply -> save flow", "TEST_BASE_URL not set");
}

finish();
