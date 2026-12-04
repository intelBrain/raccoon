import assert from "node:assert/strict";
import test from "node:test";
import { can } from "./rbac.ts";
import { verifiedSkillGraph } from "./project-loop.ts";
import {
  ADMIN_RELEASE_LABEL,
  adminRefundDecision,
  adminReleaseDecision,
  deleteAccountDecision,
  forceCloseDecision,
} from "./admin-control.ts";

const platformAdmin = {
  id: "admin-1",
  role: "admin",
  department: null,
  email: "root@example.com",
  deletedAt: null,
};

test("force-close does not release escrow or create a card", () => {
  const decision = forceCloseDecision({ projectStatus: "in_progress", escrowStatus: "held", hasPortfolio: false });
  assert.equal(decision.allow, true);
  assert.equal(decision.releasePayment, false);
  assert.equal(decision.createPortfolio, false);
  assert.equal(decision.nextProjectStatus, "cancelled");
  assert.equal(decision.nextEscrowStatus, "held");

  const alreadyPaid = forceCloseDecision({ projectStatus: "completed", escrowStatus: "released", hasPortfolio: true });
  assert.equal(alreadyPaid.releasePayment, false);
  assert.equal(alreadyPaid.createPortfolio, false);
  assert.equal(alreadyPaid.nextEscrowStatus, "released");
});

test("admin release requires both completion marks and is not a Paystack confirmation", () => {
  const employerOnly = adminReleaseDecision({
    projectStatus: "in_progress",
    escrowStatus: "held",
    employerMarked: true,
    seekerMarked: false,
    hasPortfolio: false,
  });
  assert.equal(employerOnly.allow, false);
  assert.equal(employerOnly.releasePayment, false);
  assert.equal(employerOnly.createPortfolio, false);
  assert.equal(employerOnly.label, null);

  const seekerOnly = adminReleaseDecision({
    projectStatus: "in_progress",
    escrowStatus: "held",
    employerMarked: false,
    seekerMarked: true,
    hasPortfolio: false,
  });
  assert.equal(seekerOnly.allow, false);
  assert.equal(seekerOnly.createPortfolio, false);

  const both = adminReleaseDecision({
    projectStatus: "in_progress",
    escrowStatus: "held",
    employerMarked: true,
    seekerMarked: true,
    hasPortfolio: false,
  });
  assert.equal(both.allow, true);
  assert.equal(both.releasePayment, true);
  assert.equal(both.createPortfolio, true);
  assert.equal(both.label, ADMIN_RELEASE_LABEL);
  assert.equal(both.label, "Released by an administrator");
  assert.notEqual(both.label, "Confirmed by Paystack");
});

test("refund does not create a card, mark the talent paid, or call a provider", () => {
  const refund = adminRefundDecision({ status: "held", hasPortfolio: false });
  assert.equal(refund.allow, true);
  assert.equal(refund.nextStatus, "refunded");
  assert.equal(refund.createPortfolio, false);
  assert.equal(refund.markTalentPaid, false);
  assert.equal(refund.callProvider, false);

  const withCard = adminRefundDecision({ status: "released", hasPortfolio: true });
  assert.equal(withCard.createPortfolio, false);
  assert.equal(withCard.markTalentPaid, false);
  assert.equal(withCard.callProvider, false);
});

test("a revoked card is excluded from the skill count", () => {
  const graph = verifiedSkillGraph([
    { skills: ["Design"], completed: true, released: true, revoked: true },
    { skills: ["Design", "Writing"], completed: true, released: true, revoked: false },
    { skills: ["Design"], completed: true, released: true },
  ]);
  const design = graph.find((item) => item.skill === "Design");
  assert.equal(design?.count, 2);
  assert.equal(graph.find((item) => item.skill === "Writing")?.count, 1);

  const onlyRevoked = verifiedSkillGraph([
    { skills: ["Design"], completed: true, released: true, revoked: true },
  ]);
  assert.equal(onlyRevoked.length, 0);
});

test("delete refuses the last platform admin", () => {
  const last = deleteAccountDecision({
    actorIsPlatformAdmin: true,
    target: platformAdmin,
    confirmEmail: "root@example.com",
    livePlatformAdminCount: 1,
  });
  assert.equal(last.allow, false);
  assert.match(last.reason, /last platform administrator/i);

  const typedWrong = deleteAccountDecision({
    actorIsPlatformAdmin: true,
    target: platformAdmin,
    confirmEmail: "other@example.com",
    livePlatformAdminCount: 2,
  });
  assert.equal(typedWrong.allow, false);

  const whenAnotherRemains = deleteAccountDecision({
    actorIsPlatformAdmin: true,
    target: platformAdmin,
    confirmEmail: "ROOT@example.com",
    livePlatformAdminCount: 2,
  });
  assert.equal(whenAnotherRemains.allow, true);

  const departmentActor = deleteAccountDecision({
    actorIsPlatformAdmin: false,
    target: { id: "seeker-1", role: "seeker", department: null, email: "talent@example.com", deletedAt: null },
    confirmEmail: "talent@example.com",
    livePlatformAdminCount: 2,
  });
  assert.equal(departmentActor.allow, false);
});

test("department admins do not gain refund, delete, fee, or verification-revoke powers", () => {
  for (const department of ["finance", "accounting", "human-resources", "legal", "it"]) {
    const attributes = { department };
    assert.equal(can("admin", "payments:refund", attributes), false);
    assert.equal(can("admin", "platform:payments", attributes), false);
    assert.equal(can("admin", "users:delete", attributes), false);
    assert.equal(can("admin", "platform:fees", attributes), false);
    assert.equal(can("admin", "portfolio:revoke", attributes), false);
  }
  assert.equal(can("admin", "users:delete"), true);
  assert.equal(can("admin", "platform:fees"), true);
  assert.equal(can("admin", "portfolio:revoke"), true);
  assert.equal(can("admin", "platform:payments"), true);
});
