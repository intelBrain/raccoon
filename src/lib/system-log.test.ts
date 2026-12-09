import assert from "node:assert/strict";
import test from "node:test";
import { canReadvertiseJob, canReadvertiseProject, jobIsListed, projectIsListed } from "./listing-visibility.ts";
import { categoryClause, describeAudit } from "./system-log.ts";

test("system log turns stored actions into readable activity", () => {
  assert.deepEqual(describeAudit("auth.login"), {
    title: "Signed in",
    sentence: "Signed in",
    category: "sign-in",
  });
  assert.equal(describeAudit("ui.click", JSON.stringify({ label: "Apply now" })).sentence, "Clicked “Apply now”");
  assert.equal(describeAudit("ui.view", JSON.stringify({ label: "/jobs" })).sentence, "Opened /jobs");
  assert.equal(describeAudit("application.stage", JSON.stringify({ stage: "hired" })).sentence, "Moved an application to hired");
  assert.equal(describeAudit("finance.alert.note").category, "payments");
  assert.equal(describeAudit("admin.user.delete").category, "admin");
  assert.match(describeAudit("custom.widget.saved").sentence, /Custom widget saved/);
  assert.equal(describeAudit("job.readvertise").sentence, "Advertised a job again");
  assert.equal(describeAudit("project.readvertise").sentence, "Advertised a project again");
});

test("awarded work leaves the public listing and can be advertised again", () => {
  assert.equal(jobIsListed({ status: "open", hired: false }), true);
  assert.equal(jobIsListed({ status: "open", hired: true }), false);
  assert.equal(jobIsListed({ status: "closed", hired: true }), false);
  assert.equal(projectIsListed({ status: "open", acceptedSeekerId: null }), true);
  assert.equal(projectIsListed({ status: "accepted", acceptedSeekerId: "talent" }), false);
  assert.equal(projectIsListed({ status: "open", acceptedSeekerId: "talent" }), false);
  assert.equal(canReadvertiseJob({ status: "closed", hired: true }), true);
  assert.equal(canReadvertiseJob({ status: "open", hired: false }), false);
  assert.equal(canReadvertiseProject({ status: "accepted", acceptedSeekerId: "talent" }), true);
  assert.equal(canReadvertiseProject({ status: "open", acceptedSeekerId: null }), false);
});

test("system log categories narrow the query without dropping unknown filters", () => {
  assert.equal(categoryClause("all"), null);
  assert.equal(categoryClause("nope"), null);
  const navigation = categoryClause("navigation");
  assert.ok(navigation && "action" in navigation);
});
