import { NextRequest, NextResponse } from "next/server";
import { currentUser, isPlatformAdmin } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { hasSameOrigin } from "@/lib/request-origin";
import {
  DEFAULT_DIRECT_CONNECT_FEE_MINOR,
  parseDirectConnectFee,
  saveDirectConnectBaseFee,
} from "@/lib/direct-connect-fee";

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
  if (
    !isPlatformAdmin(user) &&
    !can(user.role, "hr:people", attributes) &&
    !can(user.role, "it:audit", attributes)
  ) {
    return NextResponse.json({ error: "Only platform, HR, or IT administrators can change this fee." }, { status: 403 });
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

  await saveDirectConnectBaseFee(baseFeeMinor, user.id);
  return NextResponse.json({ baseFeeMinor }, { headers: { "Cache-Control": "no-store" } });
}
