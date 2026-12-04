import { NextRequest } from "next/server";
import { requirePermission } from "@/lib/auth";
import { submitMpesaReceipt } from "@/lib/connections";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return Response.json({ error: "Cross-origin request rejected." }, { status: 403 });
  let user;
  try {
    user = await requirePermission("connections:create");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not authorize this request.";
    return Response.json({ error: message }, { status: message === "Unauthorized" ? 401 : 403 });
  }
  const form = await request.formData();
  const connectionId = String(form.get("connectionId") || "");
  if (!connectionId) return redirectToPath("/seeker?payment=mpesa-error");
  try {
    await submitMpesaReceipt(user.id, connectionId, String(form.get("receipt") || ""));
    return redirectToPath("/seeker?payment=mpesa-submitted");
  } catch (error) {
    const message = error instanceof Error ? error.message : "The M-Pesa receipt could not be recorded.";
    return redirectToPath(`/pay/mpesa?connection=${encodeURIComponent(connectionId)}&error=${encodeURIComponent(message)}`);
  }
}
