import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LetterheadBanner } from "@/components/letterhead-banner";
import { LiveExcelBoard } from "@/components/live-excel-board";
import { appOrigin, COMPANY_LETTERHEAD } from "@/lib/reports/letterhead";
import { formatReportCell } from "@/lib/reports/format";
import { liveWorkbook, scopedReport } from "@/lib/reports/issue";
import { qrPng } from "@/lib/reports/qr";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Live Excel",
  robots: { index: false, follow: false },
};

export default async function LiveExcelPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ sheet?: string }>;
}) {
  const { token } = await params;
  const query = await searchParams;
  const workbook = await liveWorkbook(token);
  if (!workbook) notFound();
  const report = await scopedReport(workbook.scope, workbook.owner).catch((error: unknown) => {
    if (error instanceof Error && error.message === "Forbidden") notFound();
    throw error;
  });
  const letterhead = report.letterhead ?? COMPANY_LETTERHEAD;
  const sheetName = query.sheet && report.sheets.some((sheet) => sheet.name === query.sheet) ? query.sheet : report.sheets[0]?.name;
  const sheet = report.sheets.find((item) => item.name === sheetName) ?? report.sheets[0];
  const verifyUrl = `${appOrigin()}/verify/${workbook.signature.id}`;
  const qr = await qrPng(verifyUrl, { on: "dark" });
  const shareUrl = `${appOrigin()}/live/${token}`;

  return (
    <main className="live-excel">
      <LetterheadBanner
        kicker={letterhead.detail}
        name={letterhead.name}
        title={report.title}
        issued=""
        qrDataUrl={`data:image/png;base64,${Buffer.from(qr).toString("base64")}`}
        code={workbook.signature.id}
      />
      <LiveExcelBoard
        token={token}
        shareUrl={shareUrl}
        names={report.sheets.map((item) => item.name)}
        updatedAt={report.generatedAt.toISOString()}
        initialSheet={sheet ? {
          name: sheet.name,
          columns: sheet.columns,
          rows: sheet.rows.map((row) => sheet.columns.map((_, index) => formatReportCell(row[index] ?? null))),
        } : null}
      />
    </main>
  );
}
