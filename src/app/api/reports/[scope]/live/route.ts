import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { reportDecision } from "@/lib/reports/access";
import { openLiveWorkbook } from "@/lib/reports/issue";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: { params: Promise<{ scope: string }> }) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const { scope } = await params;
  const user = await currentUser();
  const decision = reportDecision(scope, "xlsx", user && { role: user.role, department: user.department });
  if (decision === 404) return NextResponse.json({ error: "Unknown report." }, { status: 404 });
  if (decision === 401) return NextResponse.json({ error: "Sign in to open this workbook." }, { status: 401 });
  if (decision !== 200 || !user) return NextResponse.json({ error: "You do not have access to this workbook." }, { status: 403 });
  try {
    const token = await openLiveWorkbook(scope, user.id);
    return redirectToPath(`/live/${token}`);
  } catch (error) {
    console.error("Could not open the live workbook:", error);
    return NextResponse.json({ error: "The live workbook could not be opened." }, { status: 503 });
  }
}
