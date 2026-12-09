import PDFDocument from "pdfkit";
import { VERIFIED_BADGE } from "./project-loop";

export type PortfolioPdfCard = {
  title: string;
  talentName: string | null;
  skills: string[];
  outcome: string;
  completedLabel: string;
  qr?: Buffer;
  verifyUrl?: string;
};

export function portfolioCardPdf(card: PortfolioPdfCard) {
  const doc = new PDFDocument({ size: "A4", margin: 56 });
  const chunks: Buffer[] = [];
  const done = new Promise<Uint8Array>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks))));
    doc.on("error", reject);
  });
  const width = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  doc.font("Helvetica-Bold").fontSize(12).fillColor("#047857").text(VERIFIED_BADGE.toUpperCase(), { width });
  doc.moveDown(0.8);
  doc.font("Helvetica-Bold").fontSize(22).fillColor("#111827").text(card.title, { width });
  if (card.talentName) {
    doc.moveDown(0.4);
    doc.font("Helvetica").fontSize(12).fillColor("#475569").text(card.talentName, { width });
  }
  doc.moveDown(1);
  doc.font("Helvetica-Bold").fontSize(11).fillColor("#111827").text("Skills", { width });
  doc.moveDown(0.2);
  doc.font("Helvetica").fontSize(12).fillColor("#334155").text(card.skills.join(", ") || "—", { width });
  doc.moveDown(0.8);
  doc.font("Helvetica-Bold").fontSize(11).fillColor("#111827").text("Outcome", { width });
  doc.moveDown(0.2);
  doc.font("Helvetica").fontSize(12).fillColor("#334155").text(card.outcome || "—", { width });
  doc.moveDown(0.8);
  doc.font("Helvetica-Bold").fontSize(11).fillColor("#111827").text("Completed", { width });
  doc.moveDown(0.2);
  doc.font("Helvetica").fontSize(12).fillColor("#334155").text(card.completedLabel, { width });
  if (card.qr) {
    const x = doc.page.margins.left;
    const y = doc.y + 16;
    doc.image(card.qr, x, y, { width: 92 });
    doc.font("Helvetica").fontSize(9).fillColor("#475569").text("Scan to verify", x + 104, y + 28, { width: width - 104 });
    if (card.verifyUrl) doc.fontSize(8).text(card.verifyUrl, x + 104, y + 46, { width: width - 104 });
  }
  doc.end();
  return done;
}
