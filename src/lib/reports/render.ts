import type { ReportLetterhead } from "./letterhead.ts";
import { reportSigningSecret, signReport } from "./signature.ts";

export type Report = {
  title: string;
  generatedAt: Date;
  signature?: string;
  verifyUrl?: string;
  letterhead?: ReportLetterhead;
  sheets: {
    name: string;
    columns: string[];
    rows: (string | number | boolean | Date | null)[][];
  }[];
};

/** Node.js only. Keep the two binary writers out of each other's request path. */
export async function renderReport(report: Report, format: "xlsx" | "pdf"): Promise<Uint8Array> {
  if (!Number.isFinite(report.generatedAt.getTime())) throw new RangeError("Invalid report timestamp");
  for (const sheet of report.sheets) {
    for (const [index, row] of sheet.rows.entries()) {
      if (row.length > sheet.columns.length) {
        throw new RangeError(`${sheet.name}, row ${index + 1} has values without column labels`);
      }
      for (const value of row) {
        if ((typeof value === "number" && !Number.isFinite(value)) ||
            (value instanceof Date && !Number.isFinite(value.getTime()))) {
          throw new RangeError(`${sheet.name}, row ${index + 1}: invalid number or date`);
        }
      }
    }
  }
  const signed = report.signature
    ? report
    : (() => {
        const secret = reportSigningSecret();
        if (!secret) throw new Error("Set AUTH_SECRET or REPORT_SIGNING_SECRET before downloading a signed report.");
        return { ...report, signature: signReport(report, secret) };
      })();
  if (format === "xlsx") return (await import("./xlsx.ts")).xlsx(signed);
  if (format === "pdf") return (await import("./pdf.ts")).pdf(signed);
  throw new RangeError("Unsupported report format");
}
