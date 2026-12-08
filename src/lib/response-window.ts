export const RESPONSE_WINDOWS = [
  { hours: 24, label: "Within 24 hours" },
  { hours: 48, label: "Within 2 days" },
  { hours: 72, label: "Within 3 days" },
  { hours: 168, label: "Within 1 week" },
] as const;

export function parseResponseHours(value: unknown) {
  const hours = typeof value === "number" ? value : Number(String(value ?? "").trim());
  if (!RESPONSE_WINDOWS.some((item) => item.hours === hours)) {
    throw new Error("Choose how quickly you reply.");
  }
  return hours;
}

export function responseWindowLabel(hours: number | null | undefined) {
  return RESPONSE_WINDOWS.find((item) => item.hours === hours)?.label ?? null;
}
