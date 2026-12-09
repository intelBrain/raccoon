import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { hasSameOrigin } from "@/lib/request-origin";
import { applyAccessChange } from "@/lib/access-policy";
import {
  DEFAULT_DIRECT_CONNECT_FEE_MINOR,
  parseDirectConnectFee,
  saveDirectConnectBaseFee,
} from "@/lib/direct-connect-fee";
import { getSubscriptionProgram } from "@/lib/subscription-store";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }
  const user = await currentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: user ? "Forbidden" : "Unauthorized" }, { status: user ? 403 : 401 });
  }
  const attributes = {
    department: user.department,
    suspended: user.status !== "active",
  };
  if (!can(user.role, "fees:direct-connect", attributes)) {
    return NextResponse.json({ error: "Only platform, HR, accounting, or finance administrators can change this fee." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const baseFeeMinor = body && typeof body === "object" && "baseFee" in body
    ? parseDirectConnectFee(body.baseFee)
    : null;
  if (baseFeeMinor === null) {
    return NextResponse.json({
      error: `Enter a fee between $${(DEFAULT_DIRECT_CONNECT_FEE_MINOR / 100).toFixed(2)} and $10,000.00, with up to two decimal places.`,
    }, { status: 400 });
  }
  const requested = Boolean(body && typeof body === "object" && "enabled" in body && (body as { enabled?: unknown }).enabled === true);
  const program = await getSubscriptionProgram();
  const next = applyAccessChange(
    { subscriptionEnabled: program.enabled, directConnectEnabled: requested },
    { directConnectEnabled: requested },
  );
  const saved = await saveDirectConnectBaseFee(baseFeeMinor, next.directConnectEnabled, user.id);
  return NextResponse.json({
    ...saved,
    subscriptionEnabled: next.subscriptionEnabled,
    subscriptionMandatory: next.subscriptionMandatory,
    directConnectMandatory: next.directConnectMandatory,
  }, { headers: { "Cache-Control": "no-store" } });
}
