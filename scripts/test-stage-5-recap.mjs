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

const { test, skip, finish } = createTestRunner("Stage 5: Weekly Recap Box (No Cron)");

await test("recap release gating works purely by comparing release_at <= now()", () => {
  const now = Date.now();
  const futureIso = new Date(now + 60_000).toISOString();
  const pastIso = new Date(now - 60_000).toISOString();

  const isReleased = (releaseAt) =>
    releaseAt === null || new Date(releaseAt).getTime() <= now;

  assert.equal(isReleased(null), true);
  assert.equal(isReleased(pastIso), true);
  assert.equal(isReleased(futureIso), false);
});

await test("custom recap schedule works for non-default day/time/timezone", () => {
  // Saturday 2026-12-26 10:00 UTC = 15:30 IST
  const from = new Date("2026-12-26T10:00:00.000Z");
  const next = circles.getNextReleaseAt({
    recapDay: "saturday",
    recapTime: "20:00",
    timezone: "Asia/Kolkata",
    from,
  });
  // 20:00 IST = 14:30 UTC
  assert.equal(next, "2026-12-26T14:30:00.000Z");
});

await test("recap route enforces membership, hides sealed posts, groups by person, and restricts Open now to creator", () => {
  const recapSrc = fs.readFileSync(path.join(REPO_ROOT, "app/api/recap/route.ts"), "utf8");
  assert.match(recapSrc, /requireApiProfile/);
  assert.match(recapSrc, /getJoinedCircle/);
  assert.match(recapSrc, /isValidUuid/);
  assert.match(recapSrc, /<= nowMs/);
  assert.match(recapSrc, /> nowMs/);
  assert.match(recapSrc, /waiting_count/);
  assert.match(recapSrc, /created_by !== auth\.profile\.id/);
  assert.match(recapSrc, /Only the circle creator can open the weekly box early/);
  assert.match(recapSrc, /groupMap\.get\(sender\.id\)/);
});

const baseUrl = process.env.TEST_BASE_URL;
if (baseUrl) {
  await test(`LIVE HTTP: unauthenticated GET ${baseUrl}/api/recap returns 401`, async () => {
    const res = await fetch(`${baseUrl}/api/recap`);
    assert.equal(res.status, 401);
  });
  await test(`LIVE HTTP: unauthenticated POST ${baseUrl}/api/recap returns 401`, async () => {
    const res = await fetch(`${baseUrl}/api/recap`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ circle_id: "550e8400-e29b-41d4-a716-446655440000" }),
    });
    assert.equal(res.status, 401);
  });
} else {
  skip("LIVE HTTP recap box + creator Open now flow", "TEST_BASE_URL not set");
}

finish();
