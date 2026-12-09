export function formatReportCell(value: string | number | boolean | Date | null) {
  if (value == null || value === "") return "—";
  if (value instanceof Date) return value.toISOString().replace("T", " ").replace(/\.\d{3}Z$/, " UTC");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return Number.isInteger(value) ? value.toLocaleString("en-US") : value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return value;
}

export function formatStamp(value: Date) {
  return value.toISOString().replace("T", " ").replace(/\.\d{3}Z$/, " UTC");
}
