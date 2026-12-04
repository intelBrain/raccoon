type CountRow = { label: string; count: number };

function rows(value: unknown, labelKey: string): CountRow[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const record = item as Record<string, unknown>;
    const label = record[labelKey];
    const count = record.count;
    if (typeof label !== "string" || typeof count !== "number" || !Number.isInteger(count) || count < 0) return [];
    return [{ label, count }];
  });
}

function whole(value: unknown) {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0;
}

function total(items: CountRow[]) {
  return items.reduce((sum, item) => sum + item.count, 0);
}

function pairs(items: CountRow[]) {
  return items.map((item) => `${item.label.replaceAll("_", " ")} ${item.count.toLocaleString()}`).join(", ");
}

function moneyRows(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const record = item as Record<string, unknown>;
    if (typeof record.currency !== "string" || typeof record.count !== "number") return [];
    const amount = typeof record.amountMinor === "number" ? record.amountMinor : 0;
    return [`${record.currency} ${amount.toLocaleString()} minor units across ${record.count.toLocaleString()} succeeded payments`];
  });
}

export function draftDepartmentInsight(metrics: Record<string, unknown>) {
  const department = typeof metrics.department === "string" ? metrics.department : "department";
  const notes: string[] = [];

  if (department === "human-resources") {
    const roles = rows(metrics.accountsByRole, "role");
    const statuses = rows(metrics.accountsByKycStatus, "status");
    const people = total(roles);
    const pending = whole(metrics.pendingKycDocuments);
    notes.push(people === 0
      ? "There are no seeker or employer accounts in this count."
      : `Seeker and employer accounts: ${people.toLocaleString()} (${pairs(roles)}).`);
    if (statuses.length) notes.push(`Identity status: ${pairs(statuses)}.`);
    notes.push(pending === 0
      ? "No identity documents are waiting in the pending queue."
      : `${pending.toLocaleString()} identity document${pending === 1 ? " is" : "s are"} still marked pending.`);
    if (people > 0 && people < 5) notes.push("The account sample is small, so these counts should not be read as a trend.");
  } else if (department === "finance" || department === "accounting") {
    const statuses = rows(metrics.paymentStatuses, "status");
    const payments = total(statuses);
    notes.push(payments === 0
      ? "No payments are in this count."
      : `Payments by status: ${pairs(statuses)}.`);
    const currencies = moneyRows(metrics.successfulPaymentsByCurrency);
    notes.push(currencies.length
      ? `Succeeded totals: ${currencies.join("; ")}.`
      : "No succeeded payments are in this count.");
    if (payments > 0 && payments < 5) notes.push("The payment sample is small, so these counts should not be read as a trend.");
  } else if (department === "it") {
    const actions = rows(metrics.topAuditActions, "action");
    const recent = whole(metrics.recentAuditEvents);
    const failures = whole(metrics.recordedSignInFailures);
    notes.push(recent === 0
      ? "No audit events were counted in the recent window."
      : `${recent.toLocaleString()} audit events were counted in the recent window, including ${failures.toLocaleString()} recorded sign-in failures.`);
    notes.push(actions.length ? `Most recorded actions: ${pairs(actions.slice(0, 5))}.` : "No action totals were available.");
    notes.push("A sign-in failure count by itself is not evidence of an attack.");
    if (recent < 5) notes.push("The recent sample is small, so these counts should not be read as a trend.");
  } else {
    const work = rows(metrics.legalWorkByCategoryAndStatus, "categoryAndStatus");
    const records = total(work);
    notes.push(records === 0
      ? "No legal-work category counts were found."
      : `Legal work by category and status: ${pairs(work)}.`);
    if (records > 0 && records < 5) notes.push("The legal-work sample is small, so these counts should not be read as a trend.");
  }

  notes.push("This reading uses only the aggregate counts stored on this server. Check it before acting on it.");
  return notes.join("\n");
}
