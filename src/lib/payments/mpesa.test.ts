import assert from "node:assert/strict";
import test from "node:test";
import { formatMpesaAmount, formatMpesaNumber, mpesaCharge, normalizeMpesaReceipt } from "./mpesa.ts";

test("temporary M-Pesa collection uses the quoted figure in Kenyan shillings", () => {
  assert.equal(formatMpesaNumber(), "0745 225 845");
  assert.deepEqual(mpesaCharge(3000), { amountMinor: 3000, currency: "KES" });
  assert.equal(formatMpesaAmount(3000), "KES 30.00");
  assert.equal(mpesaCharge(99), null);
});

test("M-Pesa confirmation codes are the 10-character receipt and nothing else", () => {
  assert.equal(normalizeMpesaReceipt(" qhj7k2l3m4 "), "QHJ7K2L3M4");
  assert.equal(normalizeMpesaReceipt("QHJ7K2L3M"), null);
  assert.equal(normalizeMpesaReceipt("pin 1234"), null);
  assert.equal(normalizeMpesaReceipt("QHJ7-K2L3M"), null);
});
