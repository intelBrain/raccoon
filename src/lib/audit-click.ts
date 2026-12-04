export type ClickTrace = { path: string; label: string };

const SECRET_LABEL = /password|pin|receipt|otp|code|secret|token/i;

export function sanitizeClick(input: { path?: unknown; label?: unknown }): ClickTrace | null {
  if (typeof input.path !== "string" || !input.path.startsWith("/") || input.path.startsWith("//")) return null;
  const path = input.path.split("?")[0]?.split("#")[0]?.slice(0, 180);
  if (!path || path.includes("\\")) return null;
  const rawLabel = typeof input.label === "string" ? input.label.replace(/\s+/g, " ").trim() : "";
  if (!rawLabel || rawLabel.length > 80 || SECRET_LABEL.test(rawLabel)) return null;
  return { path, label: rawLabel };
}
