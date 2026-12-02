import assert from "node:assert/strict";
import test from "node:test";
import { csvRow, escapeCsvCell } from "./export.ts";

test("Excel-compatible CSV quoting neutralizes spreadsheet formulas", () => {
  assert.equal(escapeCsvCell('A "quoted", value'), '"A ""quoted"", value"');
  assert.equal(escapeCsvCell("=HYPERLINK(\"https://example.com\")"), '"\'=HYPERLINK(""https://example.com"")"');
  assert.equal(csvRow(["Payment ID", 1200, null]), '"Payment ID","1200",""\r\n');
});
