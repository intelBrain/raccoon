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
  assert.match(receipt.html, /#071e33/);
  assert.match(receipt.html, /cid:receipt-logo/);
  assert.match(receipt.html, /Amina &lt;Talent&gt;/);
  assert.doesNotMatch(receipt.html, /background:#fff;/);
  assert.ok(barcodeCells(serial).some((cell) => cell === "bar"));
  const signed = directConnectReceipt({
    paymentId: "payment_123",
    payerName: "Amina",
    title: "Support role",
    amountMinor: 1999,
    currency: "USD",
    paidAt: new Date("2026-12-09T00:00:00Z"),
    verifyUrl: "https://jobline-two.vercel.app/verify/QVEH7VG2FKU5",
  });
  assert.match(signed.html, /cid:receipt-qr/);
  assert.match(signed.html, /Electronic signature/);
  assert.match(signed.html, /background:transparent/);
  assert.doesNotMatch(signed.html, /background:#fff;/);
  assert.match(signed.text, /https:\/\/jobline-two\.vercel\.app\/verify\/QVEH7VG2FKU5/);
});
