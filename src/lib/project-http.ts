import { NextRequest, NextResponse } from "next/server";
import { ProjectError } from "./projects";
import { redirectToPath } from "./request-origin";

function withError(path: string, message: string) {
  const separator = path.includes("?") ? "&" : "?";
  return `${path}${separator}error=${encodeURIComponent(message)}`;
}

export function projectErrorResponse(request: NextRequest, error: unknown, fallback: string, redirectPath: string) {
  const headers = { "Cache-Control": "no-store" };
  if (error instanceof Error && error.message === "Unauthorized") {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401, headers });
  }
  const type = request.headers.get("content-type") ?? "";
  const asJson = type.includes("application/json");
  if (error instanceof ProjectError) {
    if (error.status === 401 || error.status === 403 || asJson) {
      return NextResponse.json({ error: error.message }, { status: error.status, headers });
    }
    return redirectToPath(withError(redirectPath, error.message));
  }
  const safeToShow = error instanceof Error
    && error.message.length > 0
    && error.message.length <= 180
    && !/prisma|database|secret|cannot read|undefined|is not a function/i.test(error.message);
  if (safeToShow && error instanceof Error) {
    if (asJson) return NextResponse.json({ error: error.message }, { status: 400, headers });
    return redirectToPath(withError(redirectPath, error.message));
  }
  console.error("Project request failed", error instanceof Error ? error.message : "unknown");
  return NextResponse.json({ error: fallback }, { status: 500, headers });
}
