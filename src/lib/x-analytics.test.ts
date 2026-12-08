import assert from "node:assert/strict";
import test from "node:test";
import { chartIndex, dailyTrend, dayDelta, metricFromSeries, periodDelta, trendWindowStart } from "./x-analytics.ts";

test("period delta compares the latest half with the half before it", () => {
  assert.equal(periodDelta([1, 1, 1, 1, 2, 2, 2, 2]), 100);
  assert.equal(periodDelta([4, 0, 0, 0]), -100);
  assert.equal(periodDelta([0, 0, 0, 0]), 0);
  assert.equal(periodDelta([0, 0, 5, 5]), null);
  assert.equal(periodDelta([5]), null);
  assert.equal(periodDelta([]), null);
  assert.equal(periodDelta([1, 2, 3]), 400);
});

test("daily trend counts local calendar days inside the window", () => {
  const now = new Date(2026, 11, 5, 15, 0, 0);
  const start = trendWindowStart(14, now);
  assert.equal(start.getFullYear(), 2026);
  assert.equal(start.getMonth(), 10);
  assert.equal(start.getDate(), 22);
  assert.equal(start.getHours(), 0);

  const trend = dailyTrend([
    new Date(2026, 11, 5, 1, 0, 0),
    new Date(2026, 10, 22, 12, 0, 0),
    new Date(2026, 10, 21, 12, 0, 0),
  ], 14, now);
  assert.equal(trend.length, 14);
  assert.equal(trend[0].count, 1);
  assert.equal(trend[13].count, 1);
  assert.equal(trend.slice(1, 13).every((point) => point.count === 0), true);
  assert.equal(trend[0].label, new Date(2026, 10, 22).toLocaleDateString("en", { month: "short", day: "numeric" }));
  assert.equal(trend[13].label, new Date(2026, 11, 5).toLocaleDateString("en", { month: "short", day: "numeric" }));
});

test("a click anywhere on the chart selects the day under that x position", () => {
  const padL = 36;
  const innerW = 596;
  const width = 640;
  assert.equal(chartIndex(0, 14, padL, innerW, width), 0);
  assert.equal(chartIndex(36, 14, padL, innerW, width), 0);
  assert.equal(chartIndex(36 + innerW / 14, 14, padL, innerW, width), 1);
  assert.equal(chartIndex(639, 14, padL, innerW, width), 13);
  assert.equal(chartIndex(640, 14, padL, innerW, width), 13);
  assert.equal(chartIndex(-1, 14, padL, innerW, width), null);
  assert.equal(chartIndex(10, 0, padL, innerW, width), null);
});

test("day over day change is the selected day against the day before", () => {
  assert.equal(dayDelta([2, 4, 1], 1), 100);
  assert.equal(dayDelta([2, 4, 1], 2), -75);
  assert.equal(dayDelta([0, 3], 1), null);
  assert.equal(dayDelta([4, 0], 0), null);
});

test("a series metric total matches its points", () => {
  const metric = metricFromSeries("accounts", "New accounts", [
    { label: "Dec 4", count: 2 },
    { label: "Dec 5", count: 3 },
  ]);
  assert.equal(metric.value, 5);
  assert.deepEqual(metric.series, [2, 3]);
});
