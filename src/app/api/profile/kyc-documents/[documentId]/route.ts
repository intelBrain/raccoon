import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { readKycFile } from "@/lib/kyc-files";
import { ownedKycDocuments } from "@/lib/kyc-owner";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ documentId: string }> }) {
  const user = await currentUser();
  if (!user || (user.role !== "seeker" && user.role !== "employer")) return new Response("Not found", { status: 404 });
  const { documentId } = await params;
  const document = await prisma.kycDocument.findFirst({
    where: { id: documentId, ...ownedKycDocuments(user) },
    select: { filename: true, mimeType: true, storagePath: true },
  });
  if (!document?.storagePath) return new Response("Not found", { status: 404 });
  const bytes = await readKycFile(document.storagePath);
  if (!bytes) return new Response("Not found", { status: 404 });
  const fallback = document.filename.replace(/[^\x20-\x7e]|["\\]/g, "_");
  const encoded = encodeURIComponent(document.filename).replace(/['()*]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": document.mimeType ?? "application/octet-stream",
      "Content-Disposition": `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
