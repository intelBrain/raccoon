import assert from "node:assert/strict";
import test from "node:test";
import { cleanReason, csvCell, csvLine, opsQuery, opsRange } from "./ops-board.ts";

test("ops range is day, week, month, or all time", () => {
  const now = new Date(2026, 11, 5, 12, 0, 0);
  assert.equal(opsRange("day", now).range, "day");
  assert.equal(opsRange("nope", now).range, "month");
  assert.ok(opsRange("week", now).start < now);
  assert.equal(opsRange("month", now).end.getTime(), now.getTime());
  assert.equal(opsRange("all", now).range, "all");
  assert.equal(opsRange("all", now).start.getTime(), 0);
  assert.equal(opsRange("all", now).end.getTime(), now.getTime());
});

test("csv cells quote commas and quotes", () => {
  assert.equal(csvCell("plain"), "plain");
  assert.equal(csvCell('say "hi", now'), '"say ""hi"", now"');
  assert.equal(csvLine(["USD", 1200, "ok"]), "USD,1200,ok");
});

test("ops links drop empty values and apply patches", () => {
  assert.equal(opsQuery("/admin/departments/finance", { q: "ada", page: "2" }, { page: null, status: "failed" }), "/admin/departments/finance?q=ada&status=failed");
});

test("a reason must be a short plain sentence", () => {
  assert.equal(cleanReason("short"), null);
  assert.equal(cleanReason("  Reviewed the failed fee and closed the alert.  "), "Reviewed the failed fee and closed the alert.");
  assert.equal(cleanReason("a".repeat(501)), null);
});
