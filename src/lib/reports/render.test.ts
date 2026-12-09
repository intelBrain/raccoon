import assert from "node:assert/strict";
import test from "node:test";
import ExcelJS from "exceljs";
import { PDFParse } from "pdf-parse";
import { reportDecision } from "./access.ts";
import { partyLetterhead } from "./letterhead.ts";
import { renderReport, type Report } from "./render.ts";

if ((process.env.AUTH_SECRET ?? "").length < 32) process.env.AUTH_SECRET = "test-report-signing-secret-32chars";

const generatedAt = new Date("2026-03-10T01:02:03.000Z");
const longNote = `${"é".repeat(30_000)}END`;
const report: Report = {
  title: "Fixture report — café",
  generatedAt,
  sheets: [
    {
      name: "Cases",
      columns: ["Case", "Status", "Amount (minor units)", "Created", "Active", "Notes"],
      rows: [
        ["=cmd|' Café", "succeeded", 123456, generatedAt, true, "café résumé"],
        ["Second", "rejected", 50, null, false, longNote],
      ],
    },
    { name: "Empty", columns: ["Label"], rows: [] },
  ],
};

function pattern(cell: ExcelJS.Cell) {
  const fill = cell.fill;
  return fill.type === "pattern" ? fill.fgColor?.argb : undefined;
}

test("Excel reports preserve values and distinguish particulars by color", async () => {
  const bytes = await renderReport(report, "xlsx");
  assert.equal(Buffer.from(bytes.subarray(0, 2)).toString(), "PK");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Buffer.from(bytes) as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  const cases = workbook.getWorksheet("Cases");
  assert.ok(cases);
  assert.equal(cases.getCell("A1").value, "Case");
  assert.equal(pattern(cases.getCell("A1")), "FF1492E6");
  assert.equal(cases.getCell("A1").font?.color?.argb, "FFFFFFFF");
  assert.equal(cases.getCell("A2").value, "'=cmd|' Café");
  assert.equal(cases.getCell("B2").value, "succeeded");
  assert.equal(pattern(cases.getCell("B2")), "FFE8F6EE");
  assert.equal(cases.getCell("B2").font?.color?.argb, "FF166534");
  assert.equal(pattern(cases.getCell("B3")), "FFFCE8EF");
  assert.equal(cases.getCell("B3").font?.color?.argb, "FF9D174D");
  assert.equal(cases.getCell("C2").value, 123456);
  assert.equal(pattern(cases.getCell("C2")), "FFF4F7FB");
  const created = cases.getCell("D2").value;
  assert.ok(created instanceof Date);
  assert.equal(created.getFullYear(), 2026);
  assert.equal(created.getMonth(), 2);
  assert.equal(created.getDate(), 10);
  assert.equal(created.getHours(), 1);
  assert.equal(created.getMinutes(), 2);
  assert.equal(created.getSeconds(), 3);
  assert.equal(cases.getCell("D2").numFmt, "yyyy-mm-dd hh:mm:ss");
  assert.equal(cases.getCell("E2").value, "Yes");
  assert.equal(cases.getCell("F3").value?.toString().length, 30_000);
  assert.equal(cases.getCell("G1").value, "Notes (part 2)");
  assert.match(String(cases.getCell("G3").value), /END$/);
  assert.equal(cases.views[0]?.state, "frozen");
  assert.ok(cases.autoFilter);
  const letterhead = workbook.getWorksheet("Letterhead");
  assert.equal(letterhead?.getCell("C4").value, "Raccoon Technology Limited");
  assert.match(String(letterhead?.getCell("F5").value), /Electronic signature/);
  assert.ok((letterhead?.getImages().length ?? 0) > 0);
  const empty = workbook.getWorksheet("Empty");
  assert.equal(empty?.getCell("A1").value, "Label");
  assert.notEqual(pattern(empty!.getCell("A1")), pattern(cases.getCell("A1")));
});

test("PDF reports contain every sheet, timestamp, status, and full text", async () => {
  const bytes = await renderReport(report, "pdf");
  assert.equal(Buffer.from(bytes.subarray(0, 5)).toString(), "%PDF-");
  const parser = new PDFParse({ data: Buffer.from(bytes) });
  try {
    const text = (await parser.getText()).text;
    assert.match(text, /Fixture report — café/);
    assert.match(text, /2026-03-10T01:02:03\.000Z/);
    assert.match(text, /Cases/);
    assert.match(text, /succeeded/);
    assert.match(text, /123,456/);
    assert.match(text, /café résumé/);
    assert.match(text, /Empty/);
    assert.match(text, /No records in this section/);
    assert.match(text, /END/);
    assert.match(text, /Page 1 of /);
    assert.match(text, /Electronic signature/);
    assert.match(text, /Raccoon Technology Limited/);
    assert.doesNotMatch(text, /HMAC-SHA256/);
  } finally {
    await parser.destroy();
  }
});

test("business and talent letterheads use their name and a QR signature", async () => {
  const bytes = await renderReport({ ...report, title: "Hiring report", letterhead: partyLetterhead("Nairobi Cloudworks") }, "pdf");
  const parser = new PDFParse({ data: Buffer.from(bytes) });
  try {
    const text = (await parser.getText()).text;
    assert.match(text, /Nairobi Cloudworks/);
    assert.match(text, /RACCOON TECHNOLOGY LIMITED/);
    assert.match(text, /Electronic signature/);
  } finally {
    await parser.destroy();
  }
});

test("report downloads are limited to the signed-in workspace", () => {
  const department = { role: "admin", department: "finance" };
  assert.equal(reportDecision("finance", "xlsx", department), 200);
  assert.equal(reportDecision("it", "pdf", department), 403);
  assert.equal(reportDecision("operations", "xlsx", department), 403);
  assert.equal(reportDecision("operations", "xlsx", { role: "admin", department: null }), 200);
  assert.equal(reportDecision("payments", "pdf", { role: "employer", department: null }), 403);
  assert.equal(reportDecision("employer", "xlsx", { role: "employer", department: null }), 200);
  assert.equal(reportDecision("seeker", "pdf", { role: "employer", department: null }), 403);
  assert.equal(reportDecision("employer", "csv", { role: "employer", department: null }), 404);
  assert.equal(reportDecision("employer", "xlsx", null), 401);
});
