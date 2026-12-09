import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type { Report } from "./render";

test("platform exports reconcile across UTC boundaries, deleted records, currencies and UI pagination", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "platform-report-"));
  const database = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;
  const oldUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = database;
  t.after(async () => {
    if (oldUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = oldUrl;
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--schema", "prisma/schema.prisma", "--skip-generate"], {
    env: { ...process.env, DATABASE_URL: database }, stdio: "pipe",
  });
  const { prisma: db } = await import("../db.ts");
  try {
    const { platformReport } = await import("./platform.ts");
    const end = new Date("2026-03-10T01:02:03.456Z");
    const start = new Date("2026-02-25T00:00:00Z");
    const old = new Date(+start - 1);
    const future = new Date(+end + 1);
    const base = { name: "Test", passwordHash: "fixture", role: "seeker", createdAt: start };
    await db.user.createMany({ data: [
      { ...base, id: "s", email: "s@test.invalid", lastLoginAt: end },
      { ...base, id: "e", email: "e@test.invalid", role: "employer", createdAt: old, lastLoginAt: new Date("2026-02-08T01:02:03.456Z") },
      { ...base, id: "d", email: "d@test.invalid", deletedAt: end },
      { ...base, id: "f", email: "f@test.invalid", createdAt: future },
    ] });
    const job = { employerId: "e", title: "Test", location: "Test", descriptionMd: "Test", createdAt: start };
    await db.job.createMany({ data: [
      { ...job, id: "j", slug: "j", views: 10 },
      { ...job, id: "closed", slug: "closed", status: "closed", views: 5 },
      { ...job, id: "deleted", slug: "deleted", deletedAt: end, views: 99 },
    ] });
    await db.application.createMany({ data: [
      { jobId: "j", seekerId: "s", stage: "hired", createdAt: end },
      { jobId: "deleted", seekerId: "s", createdAt: end },
      { jobId: "j", seekerId: "d", createdAt: end },
    ] });
    await db.analyticsEvent.createMany({ data: [
      { name: "prior", createdAt: old }, { name: "view", createdAt: start }, { name: "view", createdAt: end }, { name: "future", createdAt: future },
    ] });
    const payment = { provider: "test", method: "card", userId: "d", currency: "USD", status: "succeeded", amountMinor: 125, createdAt: end };
    await db.payment.createMany({ data: [
      ...Array.from({ length: 501 }, (_, i) => ({ ...payment, idempotencyKey: `usd-${i}` })),
      { ...payment, idempotencyKey: "eur", currency: "EUR", amountMinor: 250, reviewStatus: "suspended" },
      { ...payment, idempotencyKey: "returned", status: "refunded", amountMinor: 400 },
      { ...payment, idempotencyKey: "future", createdAt: future },
    ] });
    await db.auditLog.createMany({ data: Array.from({ length: 13 }, () => ({ action: "tested", entity: "fixture", createdAt: end })) });
    await db.featureFlag.create({ data: { key: "flag", enabled: true } });
    const ops = await platformReport("operations", end);
    const ledger = await platformReport("payments", end);
    function rows(r: Report, name: string) {
      const sheet = r.sheets.find(s => s.name === name);
      assert.ok(sheet, name);
      return sheet.rows;
    }
    const metrics = Object.fromEntries(rows(ops, "Operations overview").map(([key, value]) => [String(key), value]));
    assert.deepEqual([
      metrics["Total users (non-deleted)"], metrics["Users logged in today"], metrics["Users logged in during last 30 days"],
      metrics["Total jobs (non-deleted)"], metrics["Open jobs"], metrics["Total job views"], metrics["Applications (non-deleted jobs and seekers)"],
      metrics["Successful payments"], metrics["Payment transactions"],
    ], [2, 1, 2, 2, 1, 15, 1, 502, 503]);
    const trend = rows(ops, "Marketplace growth");
    assert.equal(trend.length, 14);
    assert.deepEqual(trend[0], [start, 1, 2, 0, 1]);
    assert.deepEqual(trend[13], [new Date("2026-03-10T00:00:00Z"), 0, 0, 1, 1]);
    assert.deepEqual(rows(ops, "Activity, 14 days"), [["view", 2]]);
    assert.deepEqual(rows(ops, "All tracked events"), [["view", 2], ["prior", 1]]);
    assert.deepEqual(rows(ops, "Application pipeline"), [["hired", 1]]);
    assert.deepEqual(rows(ops, "Revenue by currency"), [["EUR", 250, 1], ["USD", 62625, 501]]);
    assert.deepEqual(rows(ledger, "Payment totals"), [["EUR", "succeeded", 1, 250], ["USD", "refunded", 1, 400], ["USD", "succeeded", 501, 62625]]);
    assert.deepEqual(rows(ops, "Payment ledger"), rows(ledger, "Payment ledger"));
    const detail = rows(ledger, "Payment ledger");
    assert.equal(new Set(detail.map(r => r[0])).size, 503);
    assert.ok(detail.some(r => r[5] === "suspended" && r[10] === "d@test.invalid" && r[6] === 250));
    assert.ok(detail.every(r => r[12] instanceof Date));
    assert.equal(rows(ops, "Audit activity").length, 13);
    assert.equal(rows(ops, "Feature flags")[0][2], true);
    const listed = await db.user.findMany({ where: { id: { in: ["s", "e"] } }, select: { id: true, accountCode: true } });
    const accountCode = (id: string) => listed.find((row) => row.id === id)?.accountCode;
    assert.match(accountCode("s") ?? "", /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/);
    assert.deepEqual(rows(ops, "User accounts").map(r => r[0]), [accountCode("s"), accountCode("e")]);
    assert.equal(ops.letterhead?.name, "Raccoon Technology Limited");
  } finally {
    await db.$disconnect();
  }
});
