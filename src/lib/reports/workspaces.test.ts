import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, before, test } from "node:test";
import type { Report } from "./render";

const now = new Date("2026-03-14T12:00:00Z");
const account = (id: string, role: string, department: string | null = null) => ({ id, role, department });
const rows = (r: Report, name: string) => {
  const found = r.sheets.find(s => s.name === name);
  assert.ok(found, `Missing sheet ${name}`);
  return found.rows;
};
let directory: string;
let db: typeof import("../db.ts").prisma;
let report: typeof import("./workspaces.ts").workspaceReport;
const previous = process.env.DATABASE_URL;

before(async () => {
  directory = await mkdtemp(join(tmpdir(), "jobline-report-"));
  process.env.DATABASE_URL = `file:${join(directory, "fixture.db").replaceAll("\\", "/")}`;
  execFileSync(process.execPath, [resolve("node_modules/prisma/build/index.js"), "db", "push", "--schema", "prisma/schema.prisma", "--skip-generate"], {
    env: { ...process.env, PRISMA_HIDE_UPDATE_MESSAGE: "1" }, stdio: "pipe",
  });
  ({ prisma: db } = await import("../db.ts"));
  ({ workspaceReport: report } = await import("./workspaces.ts"));
  for (const [id, role, department] of [
    ["e", "employer", null], ["other-employer", "employer", null], ["s", "seeker", null], ["other-seeker", "seeker", null],
    ["it-admin", "admin", "it"], ["legal-admin", "admin", "legal"],
  ] as const) {
    await db.user.create({ data: { id, role, department, name: "private-name", email: `${id}@private.invalid`, passwordHash: "SECRET" } });
  }
  await db.employerProfile.create({ data: { id: "profile", userId: "e", companyName: "Example" } });
  for (const [id, employerId, deleted] of [["job", "e", false], ["archived", "e", true], ["outside", "other-employer", false]] as const) {
    await db.job.create({ data: { id, title: id, slug: id, employerId, deletedAt: deleted ? now : null, descriptionMd: "SECRET", location: "Nairobi", salaryMin: 70000, currency: "KES", views: 7 } });
  }
  for (const [id, jobId, seekerId] of [["case", "job", "s"], ["elsewhere", "outside", "other-seeker"], ["historical", "archived", "s"], ["peer", "job", "other-seeker"]]) {
    await db.application.create({ data: { id, seekerId, jobId, stage: "shortlisted", coverLetter: "SECRET", recruitmentTasks: {
      create: { id: `${id}-task`, title: "Orientation", kind: "contract", status: "approved", signedAt: now, instructions: "SECRET", responseText: "SECRET", signedName: "SECRET" },
    } } });
  }
  await db.connection.create({ data: { id: "connect", seekerId: "s", employerId: "e", jobId: "job", status: "pending_payment", feeMinor: 184, currency: "KES", pricingJson: "SECRET" } });
  await db.wallet.create({ data: { userId: "s", balance: 321, currency: "KES" } });
  await db.payment.createMany({ data: [
    ["p1", "s", "USD", 100, "succeeded", "clear"], ["p2", "s", "KES", 200, "succeeded", "suspended"],
    ["p3", "s", "USD", 50, "refunded", "clear"], ["p4", "other-seeker", "USD", 10, "succeeded", "clear"],
  ].map(([id, userId, currency, amount, status, flag]) => ({ id: String(id), userId: String(userId), currency: String(currency), amountMinor: Number(amount), status: String(status), reviewStatus: String(flag), provider: "wallet", method: "wallet", idempotencyKey: `SECRET-${id}` })) });
  await db.kycDocument.createMany({ data: [
    { id: "legacy", ownerUserId: null, employerId: "profile" }, { id: "owned", ownerUserId: "s", employerId: "profile" },
  ].map(x => ({ ...x, kind: "business", status: "approved", filename: "SECRET", storagePath: "SECRET" })) });
  await db.auditLog.createMany({ data: [
    { id: "failure", createdAt: now, action: "auth.login.failed", entity: "User", metadata: "SECRET" },
    { id: "old-failure", createdAt: new Date(+now - 86_400_001), action: "auth.login.failed", entity: "User", metadata: "SECRET" },
    { id: "hr", action: "hr.user.status", entity: "User", entityId: "s", metadata: '{"status":"suspended","secret":"SECRET"}' },
    { id: "matter", action: "legal.record.created", entity: "LegalWork", metadata: '{"title":"Contract review","category":"contract","status":"completed","summary":"SECRET"}' },
    { id: "broken-record", action: "legal.record.created", entity: "LegalWork", metadata: "null" },
    { id: "publication", action: "legal.content.reverted", entity: "LegalDocument", metadata: '{"slug":"terms"}' },
  ].map(x => ({ ...x, ip: "SECRET" })) });
  await db.departmentInboxMessage.createMany({ data: ["legal", "legal", "it"].map((department, i) => ({
    department, readAt: i === 1 ? now : null, text: "SECRET", subject: "SECRET", fromAddress: "SECRET", toAddress: "SECRET",
  })) });
});
after(async () => {
  try { await db?.$disconnect(); }
  finally {
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
    if (directory) await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("employer export uses own live and closed nondeleted posts, includes every applicant to those posts and legacy owned documents", async () => {
  const r = await report("employer", account("e", "employer"), now);
  assert.deepEqual(rows(r, "Job performance").map(x => x.slice(0, 5)), [["job", "job", "open", 7, 2]]);
  assert.deepEqual(rows(r, "Applications").map(x => x[0]).sort(), ["case", "peer"]);
  assert.deepEqual(rows(r, "Application pipeline"), [["shortlisted", 2]]);
  assert.equal(r.letterhead?.name, "Example");
  assert.equal(r.letterhead?.kind, "party");
  assert.deepEqual(rows(r, "Document reviews").map(x => x[0]), ["legacy"]);
  assert.doesNotMatch(JSON.stringify(r), /SECRET|private.invalid|elsewhere|historical|other-seeker/);
});

test("seeker keeps own historical cases and steps but no other applicants, contacts or spending", async () => {
  const r = await report("seeker", account("s", "seeker"), now);
  assert.deepEqual(rows(r, "Applications").map(x => x[0]).sort(), ["case", "historical"]);
  assert.deepEqual(rows(r, "Recruitment steps").map(x => [x[2], x[5], x[8]]).sort(), [["case-task", "approved", now], ["historical-task", "approved", now]]);
  assert.deepEqual(rows(r, "Payments by status"), [["KES", "succeeded", 1, 200], ["USD", "refunded", 1, 50], ["USD", "succeeded", 1, 100]]);
  assert.deepEqual(rows(r, "Direct Connect cases")[0].slice(0, 5), ["connect", "job", "pending_payment", 184, "KES"]);
  assert.deepEqual(rows(r, "Wallet"), [["KES", 321]]);
  assert.equal(r.letterhead?.name, "private-name");
  assert.deepEqual(rows(r, "Document reviews").map(x => x[0]), ["owned"]);
  assert.doesNotMatch(JSON.stringify(r), /SECRET|private.invalid|peer|elsewhere|p4/);
});

test("finance and accounting separate currencies, current provider statuses and administrative review flags", async () => {
  for (const scope of ["finance", "accounting"]) {
    const r = await report(scope, account("admin", "admin", scope), now);
    assert.deepEqual(rows(r, "Payments by status"), [["KES", "succeeded", 1, 200], ["USD", "refunded", 1, 50], ["USD", "succeeded", 2, 110]]);
    if (scope === "accounting") assert.deepEqual(rows(r, "Reconciliation")[0], ["KES", "suspended", "succeeded", 1, 200]);
    else assert.deepEqual(rows(r, "Successful payment channels"), [["KES", "wallet", "wallet", 1, 200], ["USD", "wallet", "wallet", 2, 110]]);
    assert.doesNotMatch(JSON.stringify(r), /SECRET|private.invalid|legal-admin|it-admin/);
  }
});

test("department reports select only relevant people, decisions and mailbox metadata", async () => {
  const hr = await report("human-resources", account("admin", "admin", null), now);
  assert.deepEqual(rows(hr, "HR decisions")[0].slice(1), ["hr.user.status", "User", "s", "suspended", null]);
  assert.equal(rows(hr, "Document reviews").length, 2);
  const legal = await report("legal", account("legal-admin", "admin", "legal"), now);
  assert.deepEqual(rows(legal, "Legal work register").find(r => r[0] === "matter")?.slice(3), ["Contract review", "contract", "completed"]);
  assert.equal(rows(legal, "Legal work register").find(r => r[0] === "broken-record")?.[5], null);
  assert.equal(rows(legal, "Publication history")[0][3], "terms");
  assert.deepEqual(rows(legal, "Department inbox"), [["legal", 2, 1, 1]]);
  const it = await report("it", account("it-admin", "admin", "it"), now);
  assert.equal(it.letterhead?.name, "Raccoon Technology Limited");
  assert.deepEqual(rows(it, "Audit action counts").find(r => r[0] === "auth.login.failed"), ["auth.login.failed", 2]);
  assert.equal(rows(it, "Sign-in monitoring")[0][2], 1);
  const itAdmin = await db.user.findUniqueOrThrow({ where: { id: "it-admin" }, select: { accountCode: true } });
  assert.match(itAdmin.accountCode ?? "", /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/);
  assert.deepEqual(rows(it, "IT administrators").map(x => x[0]), [itAdmin.accountCode]);
  assert.doesNotMatch(JSON.stringify([hr, legal, it]), /SECRET|private.invalid/);
});

test("denies mismatched department, unknown scope and personal role impersonation", async () => {
  for (const [scope, user] of [
    ["it", account("x", "admin", "legal")], ["legal", account("x", "seeker")], ["unknown", account("admin", "admin")],
    ["seeker", account("e", "employer")], ["employer", account("s", "seeker")],
  ] as const) await assert.rejects(() => report(scope, user, now), /Forbidden/);
});
