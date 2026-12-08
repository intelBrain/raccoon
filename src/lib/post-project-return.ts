const ORIGIN = "http://raccoon.invalid";

export function postProjectReturn(value: string | null | undefined) {
  if (!value) return null;
  let destination: URL;
  try {
    destination = new URL(value, ORIGIN);
  } catch {
    return null;
  }
  if (destination.origin !== ORIGIN || destination.pathname !== "/projects/new") return null;
  const next = new URLSearchParams();
  const rehire = destination.searchParams.get("rehire");
  const from = destination.searchParams.get("from");
  if (rehire && /^[\w-]{1,80}$/.test(rehire)) next.set("rehire", rehire);
  if (from && /^[a-z0-9-]{1,120}$/.test(from)) next.set("from", from);
  const query = next.toString();
  return query ? `/projects/new?${query}` : "/projects/new";
}
