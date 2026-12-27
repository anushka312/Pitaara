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
const circles = loadTsModule("lib/circles.ts");
const validation = loadTsModule("lib/validation.ts");

const { test, skip, finish } = createTestRunner("Stage 3: Circles & Invite Codes");

await test("defaults to Sunday 18:00 Asia/Kolkata", () => {
  assert.equal(circles.DEFAULT_RECAP_DAY, "sunday");
  assert.equal(circles.DEFAULT_RECAP_TIME, "18:00:00");
  assert.equal(circles.DEFAULT_TIMEZONE, "Asia/Kolkata");
});

await test("validates circle types, recap days, times, and timezones", () => {
  assert.equal(circles.isCircleType("direct"), true);
  assert.equal(circles.isCircleType("family"), true);
  assert.equal(circles.isCircleType("friends"), true);
  assert.equal(circles.isCircleType("public"), false);

  assert.equal(circles.isRecapDay("sunday"), true);
  assert.equal(circles.isRecapDay("funday"), false);

  assert.equal(circles.normalizeRecapTime("18:00"), "18:00:00");
  assert.equal(circles.normalizeRecapTime("09:30:15"), "09:30:15");
  assert.equal(circles.normalizeRecapTime("25:99"), null);

  assert.equal(circles.isValidTimeZone("Asia/Kolkata"), true);
  assert.equal(circles.isValidTimeZone("Mars/Olympus"), false);
});

await test("computes next Sunday 18:00 IST accurately (before and after Sunday 18:00)", () => {
  // Sunday 2026-12-27 12:00 UTC = 17:30 IST (30 mins BEFORE 18:00 IST)
  const before = new Date("2026-12-27T12:00:00.000Z");
  const releaseBefore = circles.getNextReleaseAt({
    recapDay: "sunday",
    recapTime: "18:00:00",
    timezone: "Asia/Kolkata",
    from: before,
  });
  assert.equal(releaseBefore, "2026-12-27T12:30:00.000Z");

  // Sunday 2026-12-27 13:00 UTC = 18:30 IST (30 mins AFTER 18:00 IST -> next Sunday!)
  const after = new Date("2026-12-27T13:00:00.000Z");
  const releaseAfter = circles.getNextReleaseAt({
    recapDay: "sunday",
    recapTime: "18:00:00",
    timezone: "Asia/Kolkata",
    from: after,
  });
  assert.equal(releaseAfter, "2027-01-03T12:30:00.000Z");
});

await test("validates UUIDs for circle_id checks", () => {
  assert.equal(validation.isValidUuid("550e8400-e29b-41d4-a716-446655440000"), true);
  assert.equal(validation.isValidUuid("not-a-uuid"), false);
});

await test("circles API routes exist and enforce auth + direct limit of 2", () => {
  const circlesSrc = fs.readFileSync(path.join(REPO_ROOT, "app/api/circles/route.ts"), "utf8");
  const joinSrc = fs.readFileSync(path.join(REPO_ROOT, "app/api/circles/join/route.ts"), "utf8");
  assert.match(circlesSrc, /requireApiProfile/);
  assert.match(circlesSrc, /invite_url/);
  assert.match(joinSrc, /Direct chats are limited to two people/);
  assert.match(joinSrc, /isValidUuid/);
});

const baseUrl = process.env.TEST_BASE_URL;
if (baseUrl) {
  await test(`LIVE HTTP: unauthenticated GET ${baseUrl}/api/circles returns 401`, async () => {
    const res = await fetch(`${baseUrl}/api/circles`);
    assert.equal(res.status, 401);
  });
} else {
  skip("LIVE HTTP circle flow (create direct/family/friends, invite code, username join)", "TEST_BASE_URL not set");
}

finish();
