import { NextRequest } from "next/server";
import { requirePermission } from "@/lib/auth";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return Response.json({ error: "Cross-origin request rejected." }, { status: 403 });
  try {
    await requirePermission("payments:refund");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not authorize this request.";
    return Response.json({ error: message }, { status: message === "Unauthorized" ? 401 : 403 });
  }
  return redirectToPath(`/admin?mpesaError=${encodeURIComponent("M-Pesa payments are confirmed only by the signed payment webhook.")}`);
}
