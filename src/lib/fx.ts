import type { FxQuote } from "./project-loop";

const SUCCESS_MS = 30 * 60 * 1000;
const FAILURE_MS = 60 * 1000;

type CacheEntry = { expiresAt: number; quote: FxQuote | null };

const store = globalThis as typeof globalThis & {
  __raccoonFx?: Map<string, CacheEntry>;
  __raccoonFxInflight?: Map<string, Promise<FxQuote | null>>;
};

function cache() {
  if (!store.__raccoonFx) store.__raccoonFx = new Map();
  return store.__raccoonFx;
}

function inflight() {
  if (!store.__raccoonFxInflight) store.__raccoonFxInflight = new Map();
  return store.__raccoonFxInflight;
}

function remember(currency: string, quote: FxQuote | null) {
  cache().set(currency, { quote, expiresAt: Date.now() + (quote ? SUCCESS_MS : FAILURE_MS) });
  return quote;
}

async function fetchQuote(currency: string): Promise<FxQuote | null> {
  try {
    const response = await fetch(`https://api.frankfurter.dev/v1/latest?from=${currency}&to=USD`, {
      signal: AbortSignal.timeout(8000),
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) return remember(currency, null);
    const body = await response.json() as { date?: unknown; rates?: { USD?: unknown } };
    const rate = body.rates?.USD;
    const date = body.date;
    if (typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0) return remember(currency, null);
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return remember(currency, null);
    return remember(currency, { rate, date });
  } catch (error) {
    console.error("Currency conversion lookup failed", currency, error instanceof Error ? error.message : "unknown");
    return remember(currency, null);
  }
}

export function usdQuote(currency: string): Promise<FxQuote | null> {
  const code = currency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(code) || code === "USD") return Promise.resolve(null);
  const hit = cache().get(code);
  if (hit && hit.expiresAt > Date.now()) return Promise.resolve(hit.quote);
  const pending = inflight().get(code);
  if (pending) return pending;
  const request = fetchQuote(code).finally(() => inflight().delete(code));
  inflight().set(code, request);
  return request;
}
