import { NextResponse } from "next/server";
import { getGuidePairs } from "@/lib/guide-store";

export async function GET() {
  const pairs = await getGuidePairs();
  return NextResponse.json(pairs, {
    headers: { "Cache-Control": "public, max-age=300, stale-while-revalidate=3600" },
  });
}
