import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  REPO_ROOT,
  createTestRunner,
  hasSupabaseEnv,
  loadEnvLocal,
  loadTsModule,
} from "./_helpers.mjs";

loadEnvLocal();
const authErrors = loadTsModule("lib/auth/errors.ts");
const validation = loadTsModule("lib/validation.ts");

const { test, skip, finish } = createTestRunner("Stage 2: Login & Profile");

await test("blocks open redirects in safeNextPath", () => {
  assert.equal(authErrors.safeNextPath("/home"), "/home");
  assert.equal(authErrors.safeNextPath("/join/ABCD2345"), "/join/ABCD2345");
  assert.equal(authErrors.safeNextPath("https://evil.example"), null);
  assert.equal(authErrors.safeNextPath("//evil.example"), null);
  assert.equal(authErrors.safeNextPath("javascript:alert(1)"), null);
  assert.equal(authErrors.safeNextPath(""), null);
});

await test("maps raw Supabase Auth errors to friendly messages", () => {
  assert.equal(authErrors.MIN_PASSWORD_LENGTH, 8);
  assert.match(authErrors.friendlyAuthError({ code: "invalid_credentials" }), /incorrect email or password/i);
  assert.match(authErrors.friendlyAuthError({ code: "email_not_confirmed" }), /confirm your email/i);
  assert.match(authErrors.friendlyAuthError({ code: "user_already_exists" }), /already registered/i);
  assert.match(authErrors.friendlyAuthError({ code: "weak_password" }), /at least 8/i);
  assert.match(authErrors.friendlyAuthError({ code: "otp_expired" }), /expired/i);
});

await test("validates profile usernames and image uploads", () => {
  assert.equal(validation.isValidUsername("asha_k"), true);
  assert.equal(validation.isValidUsername("ab"), false);
  assert.equal(validation.isValidUsername("bad name!"), false);
  assert.equal(
    validation.isValidImageFile(new File(["x"], "avatar.jpg", { type: "image/jpeg" })),
    true
  );
  assert.equal(
    validation.isValidImageFile(new File(["x"], "malware.exe", { type: "application/octet-stream" })),
    false
  );
});

await test("all auth routes and server-only guards exist", () => {
  for (const rel of [
    "app/api/auth/signup/route.ts",
    "app/api/auth/login/route.ts",
    "app/api/auth/logout/route.ts",
    "app/api/auth/forgot-password/route.ts",
    "app/api/auth/reset-password/route.ts",
    "app/auth/callback/route.ts",
    "app/auth/confirm/route.ts",
    "app/api/me/route.ts",
  ]) {
    assert.ok(fs.existsSync(path.join(REPO_ROOT, rel)), `Missing ${rel}`);
  }
  const adminSrc = fs.readFileSync(path.join(REPO_ROOT, "lib/supabase/admin.ts"), "utf8");
  assert.match(adminSrc, /import "server-only"/);
  const sarvamSrc = fs.readFileSync(path.join(REPO_ROOT, "lib/sarvam.ts"), "utf8");
  assert.match(sarvamSrc, /import "server-only"/);
});

const baseUrl = process.env.TEST_BASE_URL;
if (baseUrl) {
  await test(`LIVE HTTP: unauthenticated GET ${baseUrl}/api/me returns 401`, async () => {
    const res = await fetch(`${baseUrl}/api/me`);
    assert.equal(res.status, 401);
  });
} else {
  skip("LIVE HTTP auth check (/api/me returns 401)", "TEST_BASE_URL not set");
}

if (!hasSupabaseEnv()) {
  skip("LIVE Supabase Google/email confirmation/reset & profile photo upload", "Supabase env vars not set in .env.local");
} else {
  skip("LIVE Supabase email confirmation & Google OAuth", "requires interactive browser/email inbox");
}

finish();
