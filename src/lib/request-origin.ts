import { NextResponse, type NextRequest } from "next/server";
import { internalRedirectPath } from "./internal-redirect";
import { hasSameOriginHeaders } from "./same-origin";

export function redirectToPath(path: string, status = 303) {
  return new NextResponse(null, {
    status,
    headers: { Location: internalRedirectPath(path) },
  });
}

export function hasSameOrigin(request: NextRequest) {
  return hasSameOriginHeaders({
    origin: request.headers.get("origin"),
    host: request.headers.get("host") ?? request.nextUrl.host,
    forwardedProtocol: request.headers.get("x-forwarded-proto"),
    protocol: request.nextUrl.protocol,
  });
}
