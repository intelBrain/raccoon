import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ExcelJS from "exceljs";
import type { Report } from "./render.ts";

const HEADER_FILLS = ["D7EDE8", "D9E4F8", "E8DFF8", "F8E8D4", "F8DDE6", "D6EAF5", "E0E4F8", "D8F0E6"];
const HEADER_FONT = "1F2937";
const GROWING = { fill: "E8F6EE", font: "166534" };
const DECLINING = { fill: "FCE8EF", font: "9D174D" };
const WAITING = { fill: "FFF6E8", font: "92400E" };
const QUIET = { fill: "F4F6F8", font: "334155" };
const STATUS_TONES: Record<string, { fill: string; font: string }> = {
  succeeded: GROWING, active: GROWING, approved: GROWING, verified: GROWING, hired: GROWING,
  completed: GROWING, accepted: GROWING, open: GROWING, paid: GROWING, clear: GROWING,
  pending: WAITING, pending_payment: WAITING, in_progress: WAITING, assigned: WAITING,
  refund_pending: WAITING, on_hold: WAITING, unread: WAITING,
  failed: DECLINING, rejected: DECLINING, blocked: DECLINING, expired: DECLINING,
  refunded: DECLINING, suspended: DECLINING, closed: DECLINING, declined: DECLINING,
  draft: QUIET, read: { fill: "F3F6FB", font: "1E3A5F" },
};
const TEXT_LIMIT = 30_000;

function statusTone(value: string) {
  return STATUS_TONES[value.trim().toLowerCase().replaceAll(" ", "_")] ?? null;
}

function excelUtc(date: Date) {
  return new Date(date.getTime() + date.getTimezoneOffset() * 60_000);
}

function safeText(value: string) {
  return /^[\t\r\n ]*[=+\-@]/.test(value) ? `'${value}` : value;
}

function expand(columns: string[], rows: Report["sheets"][number]["rows"]) {
  const parts = columns.map((_, index) => {
    const longest = rows.reduce((max, row) => {
      const value = row[index];
      return typeof value === "string" ? Math.max(max, value.length) : max;
    }, 0);
    return Math.max(1, Math.ceil(longest / TEXT_LIMIT));
  });
  const headers = columns.flatMap((column, index) =>
    Array.from({ length: parts[index] }, (_, part) => part === 0 ? column : `${column} (part ${part + 1})`));
  const body = rows.map((row) => columns.flatMap((_, index) => {
    const value = row[index] ?? null;
    if (parts[index] === 1) return [value];
    const text = typeof value === "string" ? value : "";
    return Array.from({ length: parts[index] }, (_, part) => {
      if (part === 0 && typeof value !== "string") return value;
      return text.slice(part * TEXT_LIMIT, (part + 1) * TEXT_LIMIT) || null;
    });
  }));
  return { headers, body };
}

function fill(argb: string): ExcelJS.Fill {
  return { type: "pattern", pattern: "solid", fgColor: { argb: `FF${argb}` } };
}

export async function xlsx(report: Report): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  const letterhead = workbook.addWorksheet("Letterhead");
  const logoFile = [join(process.cwd(), "public", "raccoon-logo.png"), join(process.cwd(), "public", "raccoon-icon.png")].find((path) => existsSync(path));
  if (logoFile) {
    const image = workbook.addImage({ buffer: readFileSync(logoFile) as unknown as ExcelJS.Buffer, extension: "png" });
    letterhead.addImage(image, { tl: { col: 0, row: 0 }, ext: { width: 72, height: 72 } });
  }
  letterhead.getCell("C2").value = "Raccoon Inc.";
  letterhead.getCell("C2").font = { bold: true, size: 18, color: { argb: "FF1F2937" } };
  letterhead.getCell("C3").value = report.title;
  letterhead.getCell("C4").value = `Generated ${report.generatedAt.toISOString()}`;
  letterhead.getCell("C5").value = report.signature ? `Electronically signed · HMAC-SHA256 · ${report.signature}` : "Unsigned";
  letterhead.getColumn(3).width = 88;
  workbook.creator = "Raccoon";
  workbook.created = report.generatedAt;
  workbook.title = report.title;
  const names = new Set<string>();
  report.sheets.forEach((sheet, sheetIndex) => {
    if (sheet.name.length > 31 || /[\\/?*[\]:]/.test(sheet.name) || names.has(sheet.name)) {
      throw new RangeError(`Worksheet name “${sheet.name}” is not a valid Excel sheet name.`);
    }
    names.add(sheet.name);
    const tab = HEADER_FILLS[sheetIndex % HEADER_FILLS.length];
    const { headers, body } = expand(sheet.columns, sheet.rows);
    const worksheet = workbook.addWorksheet(sheet.name, {
      views: [{ state: "frozen", ySplit: 1 }],
      properties: { tabColor: { argb: `FF${tab}` } },
    });
    const header = worksheet.addRow(headers);
    header.height = 22;
    header.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: `FF${HEADER_FONT}` }, name: "Calibri", size: 11 };
      cell.fill = fill(tab);
      cell.alignment = { vertical: "middle", wrapText: true };
    });
    body.forEach((row, rowIndex) => {
      const excelRow = worksheet.addRow([]);
      row.forEach((value, cellIndex) => {
        const cell = excelRow.getCell(cellIndex + 1);
        const label = headers[cellIndex].toLowerCase();
        let background = rowIndex % 2 === 0 ? "FFFFFF" : "F8FAFC";
        if (value == null || value === "") {
          cell.value = "—";
          cell.font = { italic: true, color: { argb: "FF94A3B8" } };
        } else if (value instanceof Date) {
          cell.value = excelUtc(value);
          cell.numFmt = "yyyy-mm-dd hh:mm:ss";
          background = "F5F3FF";
        } else if (typeof value === "number") {
          cell.value = value;
          cell.numFmt = Number.isInteger(value) ? "#,##0" : "#,##0.00";
          if (/amount|balance|fee|salary|minor|views|count|records|attempts|transactions|score/.test(label)) {
            background = "F4F7FB";
            cell.font = { color: { argb: "FF1F2937" } };
          }
        } else if (typeof value === "boolean") {
          cell.value = value ? "Yes" : "No";
          background = value ? GROWING.fill : QUIET.fill;
          cell.font = { bold: true, color: { argb: value ? `FF${GROWING.font}` : `FF${QUIET.font}` } };
        } else {
          cell.value = safeText(value);
          const status = /status|stage|flag|review|action|kind|decision|result/.test(label) ? statusTone(value) : null;
          if (status) {
            background = status.fill;
            cell.font = { bold: true, color: { argb: `FF${status.font}` } };
          }
          cell.alignment = { vertical: "top", wrapText: value.length > 48 };
        }
        cell.fill = fill(background);
        cell.border = { bottom: { style: "thin", color: { argb: "FFE2E8F0" } } };
      });
    });
    headers.forEach((label, index) => {
      const samples = [label, ...body.slice(0, 40).map((row) => {
        const value = row[index];
        if (value instanceof Date) return "yyyy-mm-dd hh:mm:ss";
        return value == null ? "—" : String(value);
      })];
      worksheet.getColumn(index + 1).width = Math.min(48, Math.max(12, ...samples.map((sample) => Math.min(sample.length + 2, 48))));
    });
    worksheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: Math.max(1, body.length + 1), column: headers.length },
    };
    worksheet.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 };
    worksheet.headerFooter = {
      oddHeader: `&L${report.title}&RGenerated ${report.generatedAt.toISOString()}`,
      oddFooter: "&LDates and times are UTC&RPage &P of &N",
    };
  });
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}
