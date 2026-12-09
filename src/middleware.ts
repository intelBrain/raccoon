import { NextRequest, NextResponse } from "next/server";
import { rateLimitClientKey } from "@/lib/rate-limit-policy";

const WINDOW_MS = 60_000;
const LIMIT = 120;
const MAX_TRACKED_CLIENTS = 50_000;
const hits = new Map<string, { count: number; ts: number }>();

function withSecurityHeaders(response: NextResponse) {
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  return response;
}

export function middleware(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/api/payments/webhooks")) {
    return withSecurityHeaders(NextResponse.next());
  }
  const ip = rateLimitClientKey(request.headers);
  const now = Date.now();
  if (hits.size >= MAX_TRACKED_CLIENTS && !hits.has(ip)) {
    for (const [key, value] of hits) {
      if (now - value.ts > WINDOW_MS) hits.delete(key);
    }
    while (hits.size >= MAX_TRACKED_CLIENTS) {
      const oldest = hits.keys().next().value;
      if (oldest === undefined) break;
      hits.delete(oldest);
    }
  }
  const current = hits.get(ip);
  if (!current || now - current.ts > WINDOW_MS) {
    hits.set(ip, { count: 1, ts: now });
  } else {
    current.count += 1;
    if (current.count > LIMIT) {
      return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
    }
  }
  return withSecurityHeaders(NextResponse.next());
}

export const config = {
  matcher: ["/api/:path*"],
};
