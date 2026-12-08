import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { releaseDirectConnectFee } from "@/lib/direct-connect-escrow";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return redirectToPath("/seeker?error=Check%20the%20form%20and%20try%20again.");
  try {
    const user = await requireUser();
    if (user.role !== "seeker") return redirectToPath("/seeker");
    const form = await request.formData();
    await releaseDirectConnectFee(user.id, String(form.get("connectionId") || ""));
    return redirectToPath("/seeker?fee=held#seeker-escrow");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not release the fee.";
    if (message === "Unauthorized") return redirectToPath("/login");
    return redirectToPath(`/seeker?error=${encodeURIComponent(message.slice(0, 180))}#seeker-escrow`);
  }
}
