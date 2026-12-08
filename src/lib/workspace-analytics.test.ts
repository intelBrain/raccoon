import assert from "node:assert/strict";
import test from "node:test";
import { activityChart, breakdownRows, recordLabel } from "./workspace-analytics.ts";

test("breakdowns keep a pipeline order and combine repeated labels", () => {
  const rows = breakdownRows(["hired", "applied", "applied", "interviewed"], ["applied", "interviewed", "hired"]);
  assert.deepEqual(rows, [
    { label: "applied", count: 2 },
    { label: "interviewed", count: 1 },
    { label: "hired", count: 1 },
  ]);
  assert.equal(recordLabel("pending_payment"), "Pending Payment");
  assert.equal(recordLabel("  "), "Unspecified");
});

test("activity charts share one 14-day axis and ignore missing dates", () => {
  const now = new Date(2026, 11, 8, 12, 0, 0);
  const chart = activityChart([
    { id: "applications", label: "Applications", dates: [new Date(2026, 11, 8, 9, 0, 0), null] },
    { id: "projects", label: "Projects", dates: [undefined, new Date(2026, 10, 25, 9, 0, 0)] },
  ], 14, now);
  assert.equal(chart.points.length, 14);
  assert.equal(chart.metrics[0]?.value, 1);
  assert.equal(chart.metrics[1]?.value, 1);
  assert.equal(chart.metrics[0]?.series?.length, chart.points.length);
  assert.equal(chart.points[13], new Date(2026, 11, 8).toLocaleDateString("en", { month: "short", day: "numeric" }));
});
