import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { saveEscrowDestination } from "@/lib/escrow-accounts";
import { destinationFromRecord } from "@/lib/escrow-rails";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return redirectToPath("/login");
  const form = await request.formData();
  const side = String(form.get("side") || "");
  let home = "/seeker";
  try {
    const user = await requireUser();
    if (user.role !== "seeker" && user.role !== "employer") return redirectToPath("/");
    home = user.role === "employer" ? "/employer" : "/seeker";
    if (side !== "send" && side !== "receive") return redirectToPath(`${home}?money=error#escrow-money`);
    await saveEscrowDestination(user.id, side, destinationFromRecord(form));
    return redirectToPath(`${home}?money=saved#escrow-money`);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save that account.";
    if (message === "Unauthorized") return redirectToPath("/login");
    return redirectToPath(`${home}?money=${encodeURIComponent(message.slice(0, 180))}#escrow-money`);
  }
}
