import assert from "node:assert/strict";
import test from "node:test";
import { barcodeCells, directConnectReceipt, receiptSerial } from "./receipt.ts";

test("a Direct Connect receipt has a 9-digit serial, barcode, and lime green markup", () => {
  const serial = receiptSerial("payment_123");
  assert.match(serial, /^\d{9}$/);
  assert.equal(receiptSerial("payment_123"), serial);
  const receipt = directConnectReceipt({
    paymentId: "payment_123",
    payerName: "Amina <Talent>",
    title: "Support role",
    amountMinor: 1999,
    currency: "USD",
    paidAt: new Date("2026-12-09T00:00:00Z"),
  });
  assert.equal(receipt.serial, serial);
  assert.match(receipt.html, /#b6f23c/);
  assert.match(receipt.html, /Amina &lt;Talent&gt;/);
  assert.ok(barcodeCells(serial).some((cell) => cell === "bar"));
});
