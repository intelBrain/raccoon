import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { hasSameOrigin } from "@/lib/request-origin";
import { parseSubscriptionProgram } from "@/lib/subscription-plans";
import { applyAccessChange } from "@/lib/access-policy";
import { getDirectConnectOffer } from "@/lib/direct-connect-fee";
import { saveSubscriptionProgram } from "@/lib/subscription-store";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }
  const user = await currentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: user ? "Forbidden" : "Unauthorized" }, { status: user ? 403 : 401 });
  }
  if (!can(user.role, "fees:subscription", { department: user.department, suspended: user.status !== "active" })) {
    return NextResponse.json({ error: "Only the platform admin or Human Resources can set subscription fees." }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const program = parseSubscriptionProgram(body);
  if (!program) {
    return NextResponse.json({ error: "Enter a price from $1.00 to $10,000.00 and an application limit from 1 to 500 for each period." }, { status: 400 });
  }
  const offer = await getDirectConnectOffer();
  const next = applyAccessChange(
    { subscriptionEnabled: program.enabled, directConnectEnabled: offer.enabled },
    { subscriptionEnabled: program.enabled },
  );
  const saved = await saveSubscriptionProgram({ ...program, enabled: next.subscriptionEnabled }, user.id);
  return NextResponse.json({
    program: saved,
    directConnectEnabled: next.directConnectEnabled,
    directConnectMandatory: next.directConnectMandatory,
    subscriptionMandatory: next.subscriptionMandatory,
  }, { headers: { "Cache-Control": "no-store" } });
}
