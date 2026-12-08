import assert from "node:assert/strict";
import test from "node:test";
import { destinationLabel, parseEscrowDestination, readEscrowMoney, withEscrowMoney } from "./escrow-rails.ts";

test("escrow can be sent or received by Skrill, PayPal, M-Pesa, or a bank account", () => {
  const skrill = parseEscrowDestination("skrill", { email: "Amina@Skrill.com" });
  assert.equal(skrill.email, "amina@skrill.com");
  assert.equal(destinationLabel(skrill), "Skrill · amina@skrill.com");
  const paypal = parseEscrowDestination("paypal", { email: "talent@paypal.com" });
  assert.equal(destinationLabel(paypal), "PayPal · talent@paypal.com");
  const mpesa = parseEscrowDestination("mpesa", { phone: "+254745225845" });
  assert.equal(mpesa.phone, "0745225845");
  assert.equal(destinationLabel(mpesa), "M-Pesa · 0745 225 845");
  const bank = parseEscrowDestination("bank", { accountName: "Amina Otieno", bankName: "Equity", accountNumber: "1234567890", branch: "Westlands" });
  assert.equal(destinationLabel(bank), "Bank account · Equity · Amina Otieno · 1234567890 · Westlands");
  assert.throws(() => parseEscrowDestination("card", {}), /Choose Skrill/);
  assert.throws(() => parseEscrowDestination("mpesa", { phone: "123" }), /M-Pesa/);
  assert.throws(() => parseEscrowDestination("bank", { accountName: "A", bankName: "Equity", accountNumber: "12" }), /account number/);
});

test("saving an escrow account keeps the rest of the profile attributes", () => {
  const saved = withEscrowMoney(JSON.stringify({ timeZone: "Africa/Nairobi" }), {
    receive: parseEscrowDestination("paypal", { email: "talent@paypal.com" }),
  });
  const parsed = JSON.parse(saved) as { timeZone: string };
  assert.equal(parsed.timeZone, "Africa/Nairobi");
  assert.equal(readEscrowMoney(saved).receive?.rail, "paypal");
  assert.equal(readEscrowMoney(saved).send, null);
});
