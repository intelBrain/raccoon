import { createHash } from "node:crypto";
import { letterheadLogo } from "./reports/letterhead.ts";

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
  verifyUrl?: string;
}) {
  const serial = receiptSerial(input.paymentId);
  const amount = new Intl.NumberFormat("en", { style: "currency", currency: input.currency }).format(input.amountMinor / 100);
  const when = input.paidAt.toISOString().slice(0, 16).replace("T", " ") + " UTC";
  const code = input.verifyUrl?.split("/").filter(Boolean).at(-1) ?? "";
  const bars = barcodeCells(serial).map((cell) => `<td style="width:${cell === "bar" ? 2 : 1}px;height:54px;background:${cell === "bar" ? "#071E33" : "transparent"};padding:0;font-size:0;line-height:0">&nbsp;</td>`).join("");
  const subject = `Raccoon receipt ${serial}`;
  const verify = input.verifyUrl ? input.verifyUrl : "";
  const text = [
    "Raccoon receipt",
    serial,
    input.payerName,
    input.title,
    amount,
    when,
    verify,
  ].filter(Boolean).join("\n");
  const logo = letterheadLogo()
    ? `<img src="cid:receipt-logo" width="148" height="41" alt="" style="display:block;width:148px;height:auto;border:0;background:transparent" />`
    : "";
  const mark = input.verifyUrl
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-top:16px;background:transparent"><tr>
        <td style="padding:0 12px 0 0;background:transparent"><a href="${escapeHtml(input.verifyUrl)}" style="text-decoration:none"><img src="cid:receipt-qr" width="96" height="96" alt="" style="display:block;border:0;background:transparent" /></a></td>
        <td style="vertical-align:middle;background:transparent;color:#f3d48a;font-size:12px;font-weight:700;letter-spacing:.04em">Electronic signature<br><span style="color:#ffffff;letter-spacing:.08em">${escapeHtml(code)}</span></td>
      </tr></table>`
    : `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-top:16px;background:transparent"><tr>${bars}</tr></table>`;
  const html = `<!doctype html>
<html><body style="margin:0;background:#e7eef3;font-family:Segoe UI,Helvetica,Arial,sans-serif;color:#142033">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e7eef3;padding:28px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" style="max-width:560px;background:#ffffff;border-radius:18px;overflow:hidden">
        <tr><td style="padding:22px 22px 18px;background:#071e33;color:#ffffff">
          ${logo}
          <p style="margin:12px 0 0;font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#f3d48a;font-weight:700">Raccoon Technology Limited</p>
          <p style="margin:8px 0 0;font-size:26px;letter-spacing:.08em;font-weight:800">${serial}</p>
          <p style="margin:4px 0 0;font-size:13px;color:#d6e8f5">Direct Connect receipt</p>
          ${mark}
        </td></tr>
        <tr><td style="padding:18px 22px 22px">
          <p style="margin:0;font-size:15px;line-height:1.5"><strong>${escapeHtml(input.payerName)}</strong><br>${escapeHtml(input.title)}</p>
          <p style="margin:12px 0 0;font-size:22px;font-weight:800">${escapeHtml(amount)}</p>
          <p style="margin:4px 0 0;font-size:13px;color:#5c6770">${escapeHtml(when)}</p>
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
