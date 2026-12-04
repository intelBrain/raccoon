/** Temporary Direct Connect collection. Replace this when Paystack is verified. */
export const MPESA_TEST_NUMBER = "0745225845";

export function mpesaSendMoneyNumber(value = MPESA_TEST_NUMBER) {
  if (!/^07\d{8}$/.test(value)) throw new Error("The M-Pesa number must contain 10 digits and start with 07.");
  return value;
}

export function formatMpesaNumber(value = MPESA_TEST_NUMBER) {
  const number = mpesaSendMoneyNumber(value);
  return `${number.slice(0, 4)} ${number.slice(4, 7)} ${number.slice(7)}`;
}

export function normalizeMpesaReceipt(value: string) {
  const code = value.trim().toUpperCase().replaceAll(" ", "");
  return /^[A-Z0-9]{10}$/.test(code) ? code : null;
}

/** The current quote figure is collected in Kenyan shillings for this test. */
export function mpesaCharge(quotedMinor: number) {
  if (!Number.isSafeInteger(quotedMinor) || quotedMinor < 100 || quotedMinor > 250_000_00) return null;
  return { amountMinor: quotedMinor, currency: "KES" as const };
}

export function formatMpesaAmount(amountMinor: number) {
  const charge = mpesaCharge(amountMinor);
  if (!charge) throw new Error("The M-Pesa amount is not valid.");
  const amount = (charge.amountMinor / 100).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `KES ${amount}`;
}
