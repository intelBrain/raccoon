import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LetterheadBanner } from "@/components/letterhead-banner";
import { prisma } from "@/lib/db";
import { formatStamp } from "@/lib/reports/format";
import { appOrigin } from "@/lib/reports/letterhead";
import { qrPng } from "@/lib/reports/qr";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Verified document",
  robots: { index: false, follow: false },
};

export default async function VerifyReportPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/.test(code)) notFound();
  const signature = await prisma.reportSignature.findUnique({
    where: { id: code },
    include: { workbook: { select: { revokedAt: true, token: true } } },
  });
  if (!signature) notFound();
  const verifyUrl = `${appOrigin()}/verify/${signature.id}`;
  const qr = await qrPng(verifyUrl, { on: "dark" });
  const live = signature.workbook && !signature.workbook.revokedAt ? `${appOrigin()}/live/${signature.workbook.token}` : null;
  const company = signature.letterhead === "Raccoon Technology Limited";
  const receipt = signature.scope === "receipt";

  return (
    <main className="live-excel signature-certificate">
      <LetterheadBanner
        kicker={company ? "International House, 50 Essex Street, London, UK" : "Raccoon Technology Limited"}
        name={signature.letterhead}
        title={signature.title}
        issued={formatStamp(signature.generatedAt)}
        qrDataUrl={`data:image/png;base64,${Buffer.from(qr).toString("base64")}`}
        code={signature.id}
      />
      <section className="signature-card">
        <h2>{receipt ? "Receipt verified" : "Verified"}</h2>
        <dl>
          <div><dt>Letterhead</dt><dd>{signature.letterhead}</dd></div>
          <div><dt>Document</dt><dd>{signature.title}</dd></div>
          <div><dt>Issued</dt><dd>{signature.generatedAt.toISOString()}</dd></div>
          <div><dt>Signature ID</dt><dd>{signature.id}</dd></div>
        </dl>
        {signature.livePath ? (
          live ? <p><a href={live}>Open the live workbook</a></p> : <p>This live workbook is closed.</p>
        ) : null}
      </section>
    </main>
  );
}
