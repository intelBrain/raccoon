import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import PDFDocument from "pdfkit";
import { COMPANY_LETTERHEAD, letterheadLogo } from "./letterhead.ts";
import { qrPng, signatureCode, signatureMark } from "./qr.ts";
import type { Report } from "./render.ts";

const GROWING: [string, string] = ["#166534", "#E8F6EE"];
const DECLINING: [string, string] = ["#9D174D", "#FCE8EF"];
const WAITING: [string, string] = ["#92400E", "#FFF6E8"];
const STATUS_COLORS: Record<string, [string, string]> = {
  succeeded: GROWING, active: GROWING, approved: GROWING, verified: GROWING, hired: GROWING,
  completed: GROWING, accepted: GROWING, open: GROWING, paid: GROWING, clear: GROWING,
  pending: WAITING, pending_payment: WAITING, in_progress: WAITING, assigned: WAITING, refund_pending: WAITING,
  failed: DECLINING, rejected: DECLINING, blocked: DECLINING, expired: DECLINING,
  refunded: DECLINING, suspended: DECLINING, closed: DECLINING, declined: DECLINING,
  draft: ["#334155", "#F4F6F8"],
};

type Cell = Report["sheets"][number]["rows"][number][number];

function fontPath() {
  const candidates = [
    join(dirname(fileURLToPath(import.meta.url)), "fonts", "NotoSans-Regular.ttf"),
    join(process.cwd(), "src/lib/reports/fonts/NotoSans-Regular.ttf"),
  ];
  const found = candidates.find((path) => existsSync(path));
  if (!found) throw new Error("The Noto Sans report font is missing.");
  return found;
}

function display(value: Cell) {
  if (value == null || value === "") return "—";
  if (value instanceof Date) return value.toISOString().replace("T", " ").replace(/\.\d{3}Z$/, " UTC").replace(/Z$/, " UTC");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return Number.isInteger(value) ? value.toLocaleString("en-US") : value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return value;
}

function tone(label: string, value: Cell): [string, string] | null {
  if (typeof value !== "string" || !/status|stage|flag|review|action|kind|decision|result/i.test(label)) return null;
  return STATUS_COLORS[value.trim().toLowerCase().replaceAll(" ", "_")] ?? null;
}

export async function pdf(report: Report): Promise<Uint8Array> {
  const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 28, bufferPages: true });
  doc.registerFont("Noto", fontPath());
  doc.info.Title = report.title;
  doc.info.CreationDate = report.generatedAt;
  const chunks: Buffer[] = [];
  const done = new Promise<Uint8Array>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks))));
    doc.on("error", reject);
  });
  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  const bottom = doc.page.height - 36;
  const letterhead = report.letterhead ?? COMPANY_LETTERHEAD;
  const qr = await qrPng(signatureMark({ ...report, name: letterhead.name }), { on: "dark" });
  const code = signatureCode(report.verifyUrl);

  report.sheets.forEach((sheet, sheetIndex) => {
    if (sheetIndex > 0) doc.addPage();
    const weights = sheet.columns.map((column, index) => {
      const samples = [column, ...sheet.rows.slice(0, 12).map((row) => display(row[index] ?? null))];
      return Math.min(36, Math.max(8, ...samples.map((sample) => Math.min([...sample].length, 36))));
    });
    const weightTotal = weights.reduce((sum, weight) => sum + weight, 0);
    const columnWidths = weights.map((weight) => (weight / weightTotal) * width);
    const fontSize = sheet.columns.length > 10 ? 7 : 8;
    doc.font("Noto").fontSize(fontSize);

    const wrap = (text: string, columnWidth: number) => {
      const limit = Math.max(8, columnWidth - 8);
      const lines: string[] = [];
      for (const paragraph of text.split(/\r?\n/)) {
        let current = "";
        for (const word of paragraph.split(/(\s+)/)) {
          const next = current + word;
          if (current && doc.widthOfString(next) > limit) {
            lines.push(current.trimEnd());
            current = word.trimStart();
          } else current = next;
        }
        if (current) lines.push(current.trimEnd());
        if (!paragraph) lines.push("");
      }
      return lines.flatMap((line) => {
        if (!line || doc.widthOfString(line) <= limit) return [line];
        const pieces: string[] = [];
        let piece = "";
        for (const character of line) {
          if (piece && doc.widthOfString(piece + character) > limit) {
            pieces.push(piece);
            piece = character;
          } else piece += character;
        }
        if (piece) pieces.push(piece);
        return pieces;
      });
    };

    const logo = letterheadLogo();
    const drawHeading = () => {
      const top = 14;
      const band = 124;
      const qrSize = 64;
      const signWidth = 92;
      const qrX = left + width - qrSize - 12;
      const signX = qrX - signWidth - 8;
      const textLeft = left + 16;
      const textWidth = signX - textLeft - 12;
      doc.rect(left, top, width, band).fill("#071E33");
      doc.rect(left, top, 7, band).fill("#1492E6");
      doc.rect(left, top + band - 5, width, 5).fill("#E4B23C");
      if (logo) doc.image(logo.bytes, textLeft, top + 10, { fit: [148, 32] });
      const textTop = top + (logo ? 46 : 14);
      doc.fillColor("#F3D48A").fontSize(8).text(letterhead.detail.toUpperCase(), textLeft, textTop, { width: textWidth, height: 12, lineBreak: false });
      doc.fillColor("#FFFFFF").fontSize(15).text(letterhead.name, textLeft, textTop + 14, { width: textWidth, height: 20, lineBreak: false });
      doc.fontSize(10).text(report.title, textLeft, textTop + 36, { width: textWidth, height: 14, lineBreak: false });
      doc.fillColor("#D6E8F5").fontSize(8).text(`${sheet.name} · ${report.generatedAt.toISOString()}`, textLeft, textTop + 52, { width: textWidth, height: 12, lineBreak: false });
      doc.image(qr, qrX, top + 22, { width: qrSize, height: qrSize });
      doc.fillColor("#F3D48A").fontSize(8).text("Electronic signature", signX, top + 36, { width: signWidth, height: 12, align: "right", lineBreak: false });
      if (code) doc.fillColor("#FFFFFF").fontSize(8).text(code, signX, top + 50, { width: signWidth, height: 12, align: "right", lineBreak: false });
      doc.fontSize(fontSize);
      return top + band + 10;
    };
    const drawColumns = (y: number) => {
      const labels = sheet.columns.map((column, index) => wrap(column, columnWidths[index]));
      const height = Math.max(16, Math.max(...labels.map((lines) => lines.length)) * (fontSize + 2) + 6);
      doc.rect(left, y, width, height).fill("#0B3A5B");
      let x = left;
      labels.forEach((lines, index) => {
        doc.fillColor("#FFFFFF").text(lines.join("\n"), x + 4, y + 3, { width: columnWidths[index] - 8 });
        x += columnWidths[index];
      });
      return y + height;
    };

    let y = drawColumns(drawHeading());
    const rows = sheet.rows.length ? sheet.rows : [sheet.columns.map(() => null)];
    const empty = sheet.rows.length === 0;
    rows.forEach((row, rowIndex) => {
      const values = sheet.columns.map((_, index) => empty ? (index === 0 ? "No records in this section." : "—") : display(row[index] ?? null));
      const lines = values.map((value, index) => wrap(value, columnWidths[index]));
      const lineHeight = fontSize + 3;
      let offset = 0;
      const lineCount = Math.max(1, ...lines.map((entry) => entry.length));
      while (offset < lineCount) {
        const available = Math.max(1, Math.floor((bottom - y - 4) / lineHeight));
        const take = Math.min(available, lineCount - offset);
        if (take <= 0) {
          doc.addPage();
          y = drawColumns(drawHeading());
          continue;
        }
        const height = take * lineHeight + 6;
        let x = left;
        values.forEach((value, index) => {
          const background = rowIndex % 2 === 0 ? "#FFFFFF" : "#F4F8FB";
          doc.rect(x, y, columnWidths[index], height).fill(background);
          doc.moveTo(x, y + height).lineTo(x + columnWidths[index], y + height).strokeColor("#E6E6E6").lineWidth(0.4).stroke();
          const status = tone(sheet.columns[index], row[index] ?? null);
          const slice = lines[index].slice(offset, offset + take).join("\n");
          if (status && offset === 0) doc.roundedRect(x + 2, y + 3, Math.min(columnWidths[index] - 4, doc.widthOfString(value) + 8), fontSize + 4, 2).fill(status[1]);
          doc.fillColor(status?.[0] ?? "#0F172A").text(slice, x + 3, y + 3, { width: columnWidths[index] - 6 });
          x += columnWidths[index];
        });
        y += height;
        offset += take;
        if (offset < lineCount) {
          doc.addPage();
          y = drawColumns(drawHeading());
        }
      }
    });
  });

  const range = doc.bufferedPageRange();
  for (let page = range.start; page < range.start + range.count; page += 1) {
    doc.switchToPage(page);
    doc.font("Noto").fontSize(8).fillColor("#5C6770").text(
      `${letterhead.name} · Page ${page - range.start + 1} of ${range.count}`,
      left,
      doc.page.height - 24,
      { width, align: "right", lineBreak: false },
    );
  }
  doc.end();
  return done;
}
