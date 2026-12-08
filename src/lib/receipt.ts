import { createHash } from "node:crypto";

const CODE39: Record<string, string> = {
  "0": "nnnwwnwnn",
  "1": "wnnwnnnnw",
  "2": "nnwwnnnnw",
  "3": "wnwwnnnnn",
  "4": "nnnwwnnnw",
  "5": "wnnwwnnnn",
  "6": "nnwwwnnnn",
  "7": "nnnwnnwnw",
  "8": "wnnwnnwnn",
  "9": "nnwwnnwnn",
  "*": "nwnnwnwnn",
};

export function receiptSerial(seed: string) {
  const hash = createHash("sha256").update(seed).digest();
  const value = hash.readUInt32BE(0) % 1_000_000_000;
  return String(value).padStart(9, "0");
}

export function barcodeCells(serial: string) {
  const encoded = `*${serial}*`;
  const cells: Array<"bar" | "space"> = [];
  for (const symbol of encoded) {
    const pattern = CODE39[symbol];
    if (!pattern) continue;
    for (let index = 0; index < pattern.length; index += 1) {
      const wide = pattern[index] === "w";
      const kind = index % 2 === 0 ? "bar" : "space";
      cells.push(kind);
      if (wide) cells.push(kind);
    }
    cells.push("space");
  }
  return cells;
}

export function directConnectReceipt(input: {
  paymentId: string;
  payerName: string;
  title: string;
  amountMinor: number;
  currency: string;
  paidAt: Date;
}) {
  const serial = receiptSerial(input.paymentId);
  const amount = new Intl.NumberFormat("en", { style: "currency", currency: input.currency }).format(input.amountMinor / 100);
  const when = input.paidAt.toISOString().slice(0, 16).replace("T", " ") + " UTC";
  const bars = barcodeCells(serial).map((cell) => `<td style="width:${cell === "bar" ? 2 : 1}px;height:54px;background:${cell === "bar" ? "#14532d" : "transparent"};padding:0;font-size:0;line-height:0">&nbsp;</td>`).join("");
  const subject = `Raccoon receipt ${serial}`;
  const text = [
    "Raccoon Direct Connect receipt",
    `Serial ${serial}`,
    `${input.payerName}`,
    input.title,
    amount,
    when,
    "Raccoon® is a registered trademark of Raccoon Technology Limited.",
  ].join("\n");
  const html = `<!doctype html>
<html><body style="margin:0;background:#b6f23c;font-family:Segoe UI,Helvetica,Arial,sans-serif;color:#14532d">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#b6f23c;padding:28px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" style="max-width:560px;background:#f4ffe4;border:2px solid #65a30d;border-radius:18px">
        <tr><td style="padding:22px 22px 8px;text-align:center">
          <p style="margin:0;font-size:42px;letter-spacing:.28em;color:#d9f99d;font-weight:800">RACCOON</p>
          <p style="margin:-28px 0 0;font-size:13px;letter-spacing:.18em;text-transform:uppercase;font-weight:700">Direct Connect receipt</p>
          <p style="margin:14px 0 0;font-size:28px;letter-spacing:.18em;font-weight:800">${serial}</p>
        </td></tr>
        <tr><td style="padding:8px 22px 0">
          <p style="margin:0;font-size:15px;line-height:1.5"><strong>${escapeHtml(input.payerName)}</strong><br>${escapeHtml(input.title)}</p>
          <p style="margin:12px 0 0;font-size:22px;font-weight:800">${escapeHtml(amount)}</p>
          <p style="margin:4px 0 0;font-size:13px">${escapeHtml(when)}</p>
        </td></tr>
        <tr><td align="center" style="padding:18px 12px 8px">
          <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>${bars}</tr></table>
          <p style="margin:6px 0 0;font-size:12px;letter-spacing:.22em">${serial}</p>
        </td></tr>
        <tr><td style="padding:8px 22px 20px;font-size:11px;line-height:1.5;text-align:center">
          This receipt confirms the Direct Connect fee. Raccoon® is a registered trademark of Raccoon Technology Limited.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
  return { serial, subject, text, html };
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[char] ?? char);
}
