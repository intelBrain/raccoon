export type OpsRange = "day" | "week" | "month" | "all";

export function opsRange(value: string | undefined, now = new Date()): { range: OpsRange; start: Date; end: Date } {
  const range: OpsRange = value === "day" || value === "week" || value === "month" || value === "all" ? value : "month";
  if (range === "all") return { range, start: new Date(0), end: now };
  const start = new Date(now);
  if (range === "day") start.setDate(start.getDate() - 1);
  else if (range === "week") start.setDate(start.getDate() - 7);
  else start.setMonth(start.getMonth() - 1);
  return { range, start, end: now };
}

export function csvCell(value: string | number) {
  const text = String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replaceAll("\"", "\"\"")}"`;
  return text;
}

export function csvLine(cells: Array<string | number>) {
  return cells.map(csvCell).join(",");
}

export function opsQuery(path: string, current: Record<string, string>, patch: Record<string, string | null>) {
  const params = new URLSearchParams();
  const next = { ...current, ...patch };
  for (const [key, value] of Object.entries(next)) {
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

export function cleanReason(value: string) {
  const reason = value.replace(/[\u0000-\u001F]+/g, " ").trim();
  if (reason.length < 8 || reason.length > 500) return null;
  return reason;
}
