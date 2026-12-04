import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Use an application table so an uninitialized database isn't reported as ready.
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    await prisma.job.findFirst({ select: { id: true } });
    return Response.json({ status: "ready" }, { headers });
  } catch {
    return Response.json({ status: "unavailable" }, { status: 503, headers });
  }
}
