import ExcelJS from "exceljs";
import { COMPANY_LETTERHEAD, letterheadLogo } from "./letterhead.ts";
import { qrPng, signatureCode, signatureMark } from "./qr.ts";
import type { Report } from "./render.ts";

const HEADER_FILLS = ["1492E6", "0B3A5B", "1F6F8B", "24516B", "12344D", "0E4D6C", "1B4F72", "16324F"];
const HEADER_FONT = "FFFFFF";
const GRID = "E6E6E6";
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

function headerText(value: string) {
  return value.replaceAll("&", "&&");
}

export async function xlsx(report: Report): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  const letterhead = report.letterhead ?? COMPANY_LETTERHEAD;
  const code = signatureCode(report.verifyUrl);
  const sheet = workbook.addWorksheet("Letterhead", { views: [{ showGridLines: false }], properties: { tabColor: { argb: "FFE4B23C" } } });
  const logoFile = letterheadLogo();
  sheet.getRow(1).height = 8;
  for (let column = 1; column <= 8; column += 1) sheet.getCell(1, column).fill = fill("E4B23C");
  for (let row = 2; row <= 8; row += 1) {
    sheet.getRow(row).height = row === 2 ? 36 : row === 4 ? 28 : 18;
    for (let column = 1; column <= 8; column += 1) sheet.getCell(row, column).fill = fill("071E33");
  }
  const paint = (address: string, value: string, size: number, color: string, bold = false) => {
    const cell = sheet.getCell(address);
    cell.value = value;
    cell.font = { bold, size, color: { argb: color }, name: "Calibri" };
  };
  paint("C3", letterhead.detail.toUpperCase(), 10, "FFF3D48A", true);
  paint("C4", letterhead.name, 22, "FFFFFFFF", true);
  paint("C5", report.title, 14, "FFFFFFFF", true);
  paint("C6", report.generatedAt.toISOString(), 11, "FFD6E8F5");
  paint("F5", code ? `Electronic signature\n${code}` : "Electronic signature", 12, "FFE4B23C", true);
  sheet.getCell("F5").alignment = { vertical: "middle", wrapText: true, horizontal: "right" };
  [10, 10, 42, 28, 24, 22, 16, 18].forEach((width, index) => { sheet.getColumn(index + 1).width = width; });
  if (logoFile) {
    const logo = workbook.addImage({ buffer: logoFile.bytes as unknown as ExcelJS.Buffer, extension: "png" });
    sheet.addImage(logo, { tl: { col: 2.05, row: 1.12 }, ext: { width: 148, height: 34 } });
  }
  const qr = workbook.addImage({ buffer: await qrPng(signatureMark({ ...report, name: letterhead.name }), { on: "dark" }) as unknown as ExcelJS.Buffer, extension: "png" });
  sheet.addImage(qr, { tl: { col: 6.15, row: 2.15 }, ext: { width: 96, height: 96 } });
  workbook.creator = letterhead.name;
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
    header.height = 24;
    header.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: `FF${HEADER_FONT}` }, name: "Calibri", size: 11 };
      cell.fill = fill(tab);
      cell.alignment = { vertical: "middle", wrapText: true };
      cell.border = {
        top: { style: "thin", color: { argb: `FF${tab}` } },
        left: { style: "thin", color: { argb: `FF${GRID}` } },
        bottom: { style: "thin", color: { argb: "FF0E76A8" } },
        right: { style: "thin", color: { argb: `FF${GRID}` } },
      };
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
        cell.border = {
          top: { style: "thin", color: { argb: `FF${GRID}` } },
          left: { style: "thin", color: { argb: `FF${GRID}` } },
          bottom: { style: "thin", color: { argb: `FF${GRID}` } },
          right: { style: "thin", color: { argb: `FF${GRID}` } },
        };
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
      oddHeader: `&L${headerText(letterhead.name)}&C${headerText(report.title)}&R${report.generatedAt.toISOString()}`,
      oddFooter: "&LElectronic signature&RPage &P of &N",
    };
  });
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}
