export function rateLimitClientKey(headers: Headers) {
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwardedFor = headers.get("x-forwarded-for");
  const chain = forwardedFor?.split(",").map((address) => address.trim()).filter(Boolean) ?? [];
  return chain.at(-1) ?? "unknown";
}
