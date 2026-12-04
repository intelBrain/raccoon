import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import PDFDocument from "pdfkit";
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
const TAB_COLORS = ["#D7EDE8", "#D9E4F8", "#E8DFF8", "#F8E8D4", "#F8DDE6", "#D6EAF5", "#E0E4F8", "#D8F0E6"];

type Cell = Report["sheets"][number]["rows"][number][number];

function logoPath() {
  const candidates = [
    join(process.cwd(), "public", "raccoon-logo.png"),
    join(process.cwd(), "public", "raccoon-icon.png"),
  ];
  return candidates.find((path) => existsSync(path)) ?? null;
}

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

  report.sheets.forEach((sheet, sheetIndex) => {
    if (sheetIndex > 0) doc.addPage();
    const color = TAB_COLORS[sheetIndex % TAB_COLORS.length];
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

    const logo = logoPath();
    const drawHeading = () => {
      if (logo) doc.image(logo, left, 18, { fit: [28, 28] });
      const barLeft = left + (logo ? 34 : 0);
      const barWidth = width - (logo ? 34 : 0);
      doc.rect(barLeft, 18, barWidth, 36).fill(color);
      doc.fillColor("#1F2937").fontSize(11).text(report.title, barLeft + 8, 22, { width: barWidth - 16, lineBreak: false });
      doc.fontSize(8).text(`${sheet.name} · Generated ${report.generatedAt.toISOString()} · Dates are UTC`, barLeft + 8, 38, { width: barWidth - 16, lineBreak: false });
      doc.fontSize(fontSize);
      return 62;
    };
    const drawColumns = (y: number) => {
      const labels = sheet.columns.map((column, index) => wrap(column, columnWidths[index]));
      const height = Math.max(16, Math.max(...labels.map((lines) => lines.length)) * (fontSize + 2) + 6);
      doc.rect(left, y, width, height).fill("#E2E8F0");
      let x = left;
      labels.forEach((lines, index) => {
        doc.fillColor("#0F172A").text(lines.join("\n"), x + 3, y + 3, { width: columnWidths[index] - 6 });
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
          const background = rowIndex % 2 === 0 ? "#FFFFFF" : "#F8FAFC";
          doc.rect(x, y, columnWidths[index], height).fill(background);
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
    const signature = report.signature ? `Electronically signed · HMAC-SHA256 · ${report.signature.slice(0, 24)}` : "Unsigned";
    doc.font("Noto").fontSize(8).fillColor("#475569").text(
      `${signature} · Page ${page - range.start + 1} of ${range.count}`,
      left,
      doc.page.height - 24,
      { width, align: "right", lineBreak: false },
    );
  }
  doc.end();
  return done;
}
