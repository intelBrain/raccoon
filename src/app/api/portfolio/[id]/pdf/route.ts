import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { portfolioCardPdf } from "@/lib/portfolio-pdf";
import { issueCertificate } from "@/lib/reports/issue";
import { qrPng } from "@/lib/reports/qr";
import { publishedOutcome, validTimeZone } from "@/lib/project-loop";
import { parseJson } from "@/lib/json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function completedLabel(date: Date, timeZone: string) {
  const formatted = new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
    timeZoneName: "short",
  }).format(date);
  return `${formatted} · ${timeZone}`;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const item = await prisma.portfolioItem.findUnique({
    where: { id },
    select: {
      title: true,
      skills: true,
      outcomeSummary: true,
      deliverablesSummary: true,
      verificationRevoked: true,
      completedAt: true,
      seeker: { select: { name: true, seeker: { select: { publicProfile: true } } } },
    },
  });
  if (!item || item.verificationRevoked) return NextResponse.json({ error: "Not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  const zone = validTimeZone(request.nextUrl.searchParams.get("zone")) ?? "UTC";
  const showName = item.seeker.seeker?.publicProfile !== false;
  let qr: Buffer | undefined;
  let verifyUrl: string | undefined;
  try {
    const certificate = await issueCertificate({
      scope: "portfolio",
      title: item.title,
      generatedAt: item.completedAt,
      payload: { kind: "portfolio", title: item.title, completed: item.completedAt.toISOString() },
    });
    verifyUrl = certificate.verifyUrl;
    qr = await qrPng(verifyUrl);
  } catch (error) {
    console.error("Portfolio card was not signed", error instanceof Error ? error.message : "unknown");
  }
  const bytes = await portfolioCardPdf({
    title: item.title,
    talentName: showName ? item.seeker.name : null,
    skills: parseJson<string[]>(item.skills, []),
    outcome: publishedOutcome(item.outcomeSummary, item.deliverablesSummary),
    completedLabel: completedLabel(item.completedAt, zone),
    qr,
    verifyUrl,
  });
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": "attachment; filename=\"raccoon-verified-card.pdf\"",
      "Cache-Control": "no-store",
    },
  });
}
