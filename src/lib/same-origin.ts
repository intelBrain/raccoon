export function hasSameOriginHeaders({
  origin,
  host,
  forwardedProtocol,
  protocol,
}: {
  origin: string | null;
  host: string;
  forwardedProtocol: string | null;
  protocol: string;
}) {
  if (!origin) return true;
  try {
    const originUrl = new URL(origin);
    const externalProtocol = forwardedProtocol?.split(",")[0]?.trim();
    return originUrl.protocol === (externalProtocol ? `${externalProtocol}:` : protocol) &&
      originUrl.host === host.toLowerCase();
  } catch {
    return false;
  }
}
