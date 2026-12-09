export const SUBSCRIPTION_PLAN_IDS = ["monthly", "quarterly", "semiannual", "annual"] as const;
export type SubscriptionPlanId = (typeof SUBSCRIPTION_PLAN_IDS)[number];

export type SubscriptionPlan = {
  id: SubscriptionPlanId;
  label: string;
  months: number;
  priceMinor: number;
  applicationLimit: number;
  enabled: boolean;
};

export type SubscriptionProgram = {
  enabled: boolean;
  plans: SubscriptionPlan[];
};

const PLAN_SPECS: Record<SubscriptionPlanId, { label: string; months: number; priceMinor: number; applicationLimit: number }> = {
  monthly: { label: "Monthly", months: 1, priceMinor: 1500, applicationLimit: 5 },
  quarterly: { label: "Quarterly", months: 3, priceMinor: 4000, applicationLimit: 18 },
  semiannual: { label: "Semiannual", months: 6, priceMinor: 7200, applicationLimit: 40 },
  annual: { label: "Annual", months: 12, priceMinor: 12000, applicationLimit: 100 },
};

export function defaultSubscriptionProgram(): SubscriptionProgram {
  return {
    enabled: true,
    plans: SUBSCRIPTION_PLAN_IDS.map((id) => ({
      id,
      label: PLAN_SPECS[id].label,
      months: PLAN_SPECS[id].months,
      priceMinor: PLAN_SPECS[id].priceMinor,
      applicationLimit: PLAN_SPECS[id].applicationLimit,
      enabled: true,
    })),
  };
}

export function isSubscriptionPlanId(value: string): value is SubscriptionPlanId {
  return (SUBSCRIPTION_PLAN_IDS as readonly string[]).includes(value);
}

function dollarsToMinor(value: unknown) {
  if (typeof value !== "string" || !/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(value.trim())) return null;
  const [whole, fraction = ""] = value.trim().split(".");
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(minor) && minor >= 100 && minor <= 1_000_000 ? minor : null;
}

function applicationLimit(value: unknown) {
  const parsed = typeof value === "number" ? value : typeof value === "string" && /^\d+$/.test(value.trim()) ? Number(value) : null;
  return parsed !== null && Number.isInteger(parsed) && parsed >= 1 && parsed <= 500 ? parsed : null;
}

export function parseSubscriptionProgram(input: unknown): SubscriptionProgram | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const value = input as Record<string, unknown>;
  if (!Array.isArray(value.plans) || value.plans.length !== SUBSCRIPTION_PLAN_IDS.length) return null;
  const plans: SubscriptionPlan[] = [];
  for (const id of SUBSCRIPTION_PLAN_IDS) {
    const row = value.plans.find((item) => item && typeof item === "object" && !Array.isArray(item) && (item as { id?: unknown }).id === id) as Record<string, unknown> | undefined;
    if (!row) return null;
    const priceMinor = dollarsToMinor(row.price);
    const limit = applicationLimit(row.applicationLimit);
    if (priceMinor === null || limit === null) return null;
    plans.push({
      id,
      label: PLAN_SPECS[id].label,
      months: PLAN_SPECS[id].months,
      priceMinor,
      applicationLimit: limit,
      enabled: row.enabled === true || row.enabled === "true",
    });
  }
  return { enabled: value.enabled === true || value.enabled === "true", plans };
}

export function readSubscriptionProgram(payload: string, enabled: boolean): SubscriptionProgram | null {
  let value: unknown;
  try {
    value = JSON.parse(payload);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const data = value as { plans?: unknown };
  if (!Array.isArray(data.plans)) return null;
  return parseSubscriptionProgram({
    enabled,
    plans: data.plans.map((plan) => {
      if (!plan || typeof plan !== "object" || Array.isArray(plan)) return plan;
      const row = plan as Record<string, unknown>;
      return {
        ...row,
        price: typeof row.priceMinor === "number" ? (row.priceMinor / 100).toFixed(2) : "",
      };
    }),
  });
}

export function addPlanMonths(start: Date, months: number) {
  const next = new Date(start.getTime());
  const day = next.getUTCDate();
  next.setUTCMonth(next.getUTCMonth() + months);
  if (next.getUTCDate() !== day) next.setUTCDate(0);
  return next;
}

export function subscriptionDecision(input: {
  programEnabled: boolean;
  subscribed: boolean;
  planEnabled: boolean;
  applicationLimit: number;
  renewsAt: Date | null;
  used: number;
  now: Date;
}) {
  if (!input.programEnabled) return { required: false, allow: true, remaining: 0, reason: "" };
  const current = input.subscribed && input.planEnabled && input.renewsAt !== null && input.renewsAt.getTime() > input.now.getTime();
  if (!current || !Number.isInteger(input.applicationLimit) || input.applicationLimit < 1) {
    return { required: true, allow: false, remaining: 0, reason: "Choose a subscription before applying to projects." };
  }
  const remaining = Math.max(0, input.applicationLimit - Math.max(0, input.used));
  if (remaining < 1) {
    return { required: true, allow: false, remaining: 0, reason: "This subscription has used its application allowance." };
  }
  return { required: true, allow: true, remaining, reason: "" };
}
