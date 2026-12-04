import { NextRequest } from "next/server";
import { currentUser } from "@/lib/auth";
import { reportDecision } from "@/lib/reports/access";
import { platformReport } from "@/lib/reports/platform";
import { renderReport } from "@/lib/reports/render";
import { workspaceReport } from "@/lib/reports/workspaces";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest, { params }: { params: Promise<{ scope: string }> }) {
  const { scope } = await params;
  const format = request.nextUrl.searchParams.get("format");
  const user = await currentUser();
  const decision = reportDecision(scope, format, user && { role: user.role, department: user.department });
  if (decision === 404) return Response.json({ error: "Unknown report." }, { status: 404 });
  if (decision === 401) return Response.json({ error: "Sign in to download this report." }, { status: 401 });
  if (decision === 403 || !user || (format !== "xlsx" && format !== "pdf")) {
    return Response.json({ error: "You do not have access to this report." }, { status: 403 });
  }

  try {
    const generatedAt = new Date();
    const report = scope === "operations" || scope === "payments"
      ? await platformReport(scope, generatedAt)
      : await workspaceReport(scope, user, generatedAt);
    const bytes = await renderReport(report, format);
    const filename = `raccoon-${scope}-${generatedAt.toISOString().slice(0, 10)}.${format}`;
    return new Response(Buffer.from(bytes), {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Type": format === "xlsx"
          ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          : "application/pdf",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return Response.json({ error: "You do not have access to this report." }, { status: 403 });
    }
    console.error("Could not generate the report:", error);
    return Response.json({ error: "The report could not be generated." }, { status: 503 });
  }
}
