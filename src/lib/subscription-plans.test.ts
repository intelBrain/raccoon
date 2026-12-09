import assert from "node:assert/strict";
import test from "node:test";
import { directConnectSort } from "./matching.ts";
import { applyAccessChange } from "./access-policy.ts";
import {
  addPlanMonths,
  defaultSubscriptionProgram,
  parseSubscriptionProgram,
  subscriptionDecision,
} from "./subscription-plans.ts";

test("default subscription has four billable periods", () => {
  const program = defaultSubscriptionProgram();
  assert.deepEqual(program.plans.map((plan) => plan.id), ["monthly", "quarterly", "semiannual", "annual"]);
  assert.deepEqual(program.plans.map((plan) => plan.months), [1, 3, 6, 12]);
  assert.equal(program.enabled, true);
});

test("subscription prices and application limits are rejected outside their ranges", () => {
  const program = defaultSubscriptionProgram();
  const body = {
    enabled: true,
    plans: program.plans.map((plan) => ({
      id: plan.id,
      price: (plan.priceMinor / 100).toFixed(2),
      applicationLimit: plan.applicationLimit,
      enabled: true,
    })),
  };
  assert.equal(parseSubscriptionProgram(body)?.plans[0]?.priceMinor, 1500);
  assert.equal(parseSubscriptionProgram({ ...body, plans: body.plans.map((plan) => plan.id === "monthly" ? { ...plan, price: "0.50" } : plan) }), null);
  assert.equal(parseSubscriptionProgram({ ...body, plans: body.plans.map((plan) => plan.id === "annual" ? { ...plan, applicationLimit: 0 } : plan) }), null);
});

test("an active subscription allows applications only while allowance remains", () => {
  const now = new Date("2026-06-01T00:00:00.000Z");
  const open = subscriptionDecision({
    programEnabled: true,
    subscribed: true,
    planEnabled: true,
    applicationLimit: 5,
    renewsAt: new Date("2026-07-01T00:00:00.000Z"),
    used: 2,
    now,
  });
  assert.equal(open.allow, true);
  assert.equal(open.remaining, 3);
  const spent = subscriptionDecision({ ...{
    programEnabled: true,
    subscribed: true,
    planEnabled: true,
    applicationLimit: 5,
    renewsAt: new Date("2026-07-01T00:00:00.000Z"),
    used: 5,
    now,
  } });
  assert.equal(spent.allow, false);
  assert.match(spent.reason, /allowance/);
  const off = subscriptionDecision({
    programEnabled: false,
    subscribed: false,
    planEnabled: false,
    applicationLimit: 0,
    renewsAt: null,
    used: 0,
    now,
  });
  assert.equal(off.allow, true);
  assert.equal(off.required, false);
});

test("access switches stay independent", () => {
  const subscriptionOff = applyAccessChange(
    { subscriptionEnabled: true, directConnectEnabled: true },
    { subscriptionEnabled: false },
  );
  assert.equal(subscriptionOff.subscriptionEnabled, false);
  assert.equal(subscriptionOff.directConnectEnabled, true);
  assert.equal(subscriptionOff.directConnectMandatory, true);
  const directOff = applyAccessChange(
    { subscriptionEnabled: true, directConnectEnabled: true },
    { directConnectEnabled: false },
  );
  assert.equal(directOff.directConnectEnabled, false);
  assert.equal(directOff.subscriptionEnabled, true);
  assert.equal(directOff.subscriptionMandatory, true);
  const bothOff = applyAccessChange(
    { subscriptionEnabled: true, directConnectEnabled: true },
    { subscriptionEnabled: false, directConnectEnabled: false },
  );
  assert.equal(bothOff.subscriptionEnabled, false);
  assert.equal(bothOff.directConnectEnabled, false);
  assert.equal(bothOff.subscriptionMandatory, false);
  assert.equal(bothOff.directConnectMandatory, false);
  const bothOn = applyAccessChange(
    { subscriptionEnabled: false, directConnectEnabled: false },
    { subscriptionEnabled: true, directConnectEnabled: true },
  );
  assert.equal(bothOn.subscriptionEnabled, true);
  assert.equal(bothOn.directConnectEnabled, true);
});

test("plan months stay on the same calendar day", () => {
  const start = new Date("2026-01-31T12:00:00.000Z");
  assert.equal(addPlanMonths(start, 1).toISOString(), "2026-02-28T12:00:00.000Z");
  assert.equal(addPlanMonths(new Date("2026-01-15T00:00:00.000Z"), 12).toISOString(), "2027-01-15T00:00:00.000Z");
});

test("a paid Direct Connect sorts ahead of an unpaid application", () => {
  assert.equal(directConnectSort(false, true), 1);
  assert.equal(directConnectSort(true, false), -1);
  assert.equal(directConnectSort(true, true), 0);
});
