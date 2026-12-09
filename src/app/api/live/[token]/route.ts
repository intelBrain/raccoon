import { NextRequest } from "next/server";
import { formatReportCell } from "@/lib/reports/format";
import { issueSnapshot, liveWorkbook, scopedReport } from "@/lib/reports/issue";
import { renderReport } from "@/lib/reports/render";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const format = request.nextUrl.searchParams.get("format");
  if (format !== "xlsx" && format !== "pdf" && format !== "json") {
    return Response.json({ error: "Choose an Excel or PDF download." }, { status: 404 });
  }
  const workbook = await liveWorkbook(token);
  if (!workbook) return Response.json({ error: "This live workbook is not available." }, { status: 404 });
  if (format === "json") {
    try {
      const report = await scopedReport(workbook.scope, workbook.owner);
      const requested = request.nextUrl.searchParams.get("sheet");
      const sheet = report.sheets.find((item) => item.name === requested) ?? report.sheets[0] ?? null;
      return Response.json({
        generatedAt: report.generatedAt.toISOString(),
        names: report.sheets.map((item) => item.name),
        sheet: sheet ? {
          name: sheet.name,
          columns: sheet.columns,
          rows: sheet.rows.map((row) => sheet.columns.map((_, index) => formatReportCell(row[index] ?? null))),
        } : null,
      }, { headers: { "Cache-Control": "private, no-store" } });
    } catch (error) {
      console.error("Could not refresh the live workbook:", error);
      return Response.json({ error: "The workbook could not be refreshed." }, { status: 503 });
    }
  }
  try {
    const report = await scopedReport(workbook.scope, workbook.owner);
    const signed = await issueSnapshot(report, { scope: workbook.scope, ownerUserId: workbook.owner.id });
    const bytes = await renderReport(signed, format);
    const filename = `raccoon-${workbook.scope}-live.${format}`;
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
    console.error("Could not download the live workbook:", error);
    return Response.json({ error: "The workbook could not be downloaded." }, { status: 503 });
  }
}
