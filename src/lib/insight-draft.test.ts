import assert from "node:assert/strict";
import test from "node:test";
import { draftDepartmentInsight } from "./insight-draft.ts";

test("department insights stay inside the supplied counts", () => {
  const hr = draftDepartmentInsight({
    department: "human-resources",
    accountsByRole: [{ role: "seeker", count: 2 }, { role: "employer", count: 1 }],
    accountsByKycStatus: [{ status: "verified", count: 1 }],
    pendingKycDocuments: 4,
  });
  assert.match(hr, /seeker 2/);
  assert.match(hr, /4 identity documents/);
  assert.match(hr, /sample is small/);
  assert.doesNotMatch(hr, /fraud|attack|misconduct/i);

  const finance = draftDepartmentInsight({
    department: "finance",
    paymentStatuses: [],
    successfulPaymentsByCurrency: [],
  });
  assert.match(finance, /No payments are in this count/);

  const it = draftDepartmentInsight({
    department: "it",
    topAuditActions: [{ action: "auth.login.failed", count: 3 }],
    recentAuditEvents: 9,
    recordedSignInFailures: 3,
  });
  assert.match(it, /3 recorded sign-in failures/);
  assert.match(it, /not evidence of an attack/);
});
