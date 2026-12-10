const store = new Map<string, { expires: number; value: Promise<unknown> }>();

/** Short-lived shared read for public settings. Skipped outside production so tests stay exact. */
export function cachedRead<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  if (process.env.NODE_ENV !== "production") return load();
  const now = Date.now();
  const hit = store.get(key);
  if (hit && hit.expires > now) return hit.value as Promise<T>;
  const value = load().catch((error: unknown) => {
    const current = store.get(key);
    if (current?.value === value) store.delete(key);
    throw error;
  });
  store.set(key, { expires: now + ttlMs, value });
  return value;
}

export function dropRead(key: string) {
  store.delete(key);
}
