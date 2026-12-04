import assert from "node:assert/strict";
import test from "node:test";
import { parseHomepageStats, resolveHomepageStats } from "./homepage-stats.ts";

test("homepage figures use an admin override or the live count", () => {
  assert.deepEqual(parseHomepageStats({ openOpportunities: 12, jobSeekers: null, employers: "" }), {
    openOpportunities: 12,
    jobSeekers: null,
    employers: null,
  });
  assert.equal(parseHomepageStats({ openOpportunities: -1, jobSeekers: 1, employers: 1 }), null);
  assert.deepEqual(
    resolveHomepageStats(
      { openOpportunities: 4, jobSeekers: 9, employers: 2 },
      { openOpportunities: 40, jobSeekers: null, employers: null },
    ),
    { openOpportunities: 40, jobSeekers: 9, employers: 2 },
  );
});
