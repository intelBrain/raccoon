export type LogCategory = "sign-in" | "navigation" | "payments" | "work" | "profile" | "admin" | "other";

export const LOG_CATEGORIES = ["all", "sign-in", "navigation", "payments", "work", "profile", "admin"] as const;
export const LOG_PAGE_SIZE = 12;

type Known = { title: string; category: LogCategory };

const KNOWN: Array<[RegExp, Known]> = [
  [/^auth\.login\.failed$/, { title: "Sign-in failed", category: "sign-in" }],
  [/^auth\.login$/, { title: "Signed in", category: "sign-in" }],
  [/^auth\.logout$/, { title: "Signed out", category: "sign-in" }],
  [/^auth\.register$/, { title: "Created an account", category: "sign-in" }],
  [/^account\.password/, { title: "Changed a password", category: "sign-in" }],
  [/^ui\.click$/, { title: "Used a control", category: "navigation" }],
  [/^ui\.view$/, { title: "Opened a page", category: "navigation" }],
  [/^job\.create$/, { title: "Posted a job", category: "work" }],
  [/^job\.closed$/, { title: "Closed a job after a hire", category: "work" }],
  [/^job\.readvertise$/, { title: "Advertised a job again", category: "work" }],
  [/^project\.readvertise$/, { title: "Advertised a project again", category: "work" }],
  [/^job\.bulk$/, { title: "Imported jobs", category: "work" }],
  [/^job\.save$/, { title: "Saved a role", category: "work" }],
  [/^job\.unsave$/, { title: "Removed a saved role", category: "work" }],
  [/^application\.create$/, { title: "Submitted an application", category: "work" }],
  [/^application\.stage$/, { title: "Moved an application", category: "work" }],
  [/^project\.create$/, { title: "Posted a project", category: "work" }],
  [/^project\.apply$/, { title: "Applied to a project", category: "work" }],
  [/^project\.accept$/, { title: "Accepted talent on a project", category: "work" }],
  [/^project\.complete/, { title: "Marked a project complete", category: "work" }],
  [/^project\.cancel$/, { title: "Cancelled a project", category: "work" }],
  [/^project\.message$/, { title: "Sent a project message", category: "work" }],
  [/^project\.file$/, { title: "Added a project file", category: "work" }],
  [/^profile\.skills$/, { title: "Updated skills", category: "profile" }],
  [/^kyc\./, { title: "Updated verification", category: "profile" }],
  [/^site\.feedback/, { title: "Left or reviewed feedback", category: "profile" }],
];

function meta(raw: string) {
  try {
    const value = JSON.parse(raw) as unknown;
    return value && typeof value === "object" ? value as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

function text(value: unknown) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, 120) : "";
}

function humanize(action: string) {
  const words = action.replaceAll("_", " ").replaceAll(".", " ").replace(/\s+/g, " ").trim();
  if (!words) return "Recorded an action";
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function inferCategory(action: string): LogCategory {
  if (/auth\.|login|otp|password|session/.test(action)) return "sign-in";
  if (action.startsWith("ui.")) return "navigation";
  if (/payment|fee|escrow|refund|invoice|wallet|payout|finance|accounts\./.test(action)) return "payments";
  if (/^admin\.|flag\.|pathways|site\.|platform\.|guide|homepage|hero|social|mail/.test(action)) return "admin";
  if (/profile|kyc|skill|resume|cv|verification/.test(action)) return "profile";
  if (/job|project|application|connection|recruit|dispute|listing/.test(action)) return "work";
  return "other";
}

export function describeAudit(action: string, metadataRaw = "{}") {
  const details = meta(metadataRaw);
  const known = KNOWN.find(([pattern]) => pattern.test(action))?.[1];
  const category = known?.category ?? inferCategory(action);
  const title = known?.title ?? humanize(action);
  const label = text(details.label);
  const stage = text(details.stage);
  const reason = text(details.reason);
  let sentence = title;
  if (action === "ui.click" && label) sentence = `Clicked “${label}”`;
  else if (action === "ui.view" && label) sentence = `Opened ${label}`;
  else if (stage) sentence = `${title} to ${stage.replaceAll("_", " ")}`;
  else if (reason) sentence = `${title}. ${reason}`;
  return { title, sentence, category };
}

export function categoryClause(category: string) {
  if (category === "sign-in") return { OR: [{ action: { startsWith: "auth." } }, { action: { startsWith: "account.password" } }, { action: { contains: "login" } }, { action: { contains: "otp" } }] };
  if (category === "navigation") return { action: { startsWith: "ui." } };
  if (category === "payments") return { OR: [{ action: { contains: "payment" } }, { action: { contains: "fee" } }, { action: { contains: "escrow" } }, { action: { contains: "refund" } }, { action: { contains: "invoice" } }, { action: { contains: "wallet" } }, { action: { contains: "finance" } }, { action: { startsWith: "accounts." } }] };
  if (category === "work") return { OR: [{ action: { startsWith: "job." } }, { action: { startsWith: "project." } }, { action: { startsWith: "application." } }, { action: { startsWith: "connection." } }, { action: { startsWith: "recruit" } }, { action: { contains: "dispute" } }] };
  if (category === "profile") return { OR: [{ action: { startsWith: "profile." } }, { action: { startsWith: "kyc." } }, { action: { contains: "skill" } }, { action: { contains: "resume" } }, { action: { contains: "verification" } }, { action: { startsWith: "site.feedback" } }] };
  if (category === "admin") return { OR: [{ action: { startsWith: "admin." } }, { action: { startsWith: "flag." } }, { action: { startsWith: "platform." } }, { action: { startsWith: "pathways" } }, { action: { startsWith: "site." } }, { action: { contains: "homepage" } }] };
  return null;
}
