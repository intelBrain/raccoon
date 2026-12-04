import { NextRequest } from "next/server";
import { currentUser, audit } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return new Response("Cross-origin request rejected.", { status: 403 });
  const user = await currentUser();
  if (!user) return redirectToPath("/login");
  if (user.role !== "seeker") return redirectToPath("/");
  if (user.kycStatus === "verified") return redirectToPath("/seeker?verification=verified");
  const accepted = await prisma.kycDocument.findFirst({
    where: { ownerUserId: user.id, status: "accepted", storagePath: { not: null } },
    select: { id: true },
  });
  if (!accepted) return redirectToPath("/seeker?kycError=Upload%20a%20valid%20identity%20document.%20The%20file%20check%20verifies%20the%20account%20automatically.");
  await prisma.user.update({ where: { id: user.id }, data: { kycStatus: "verified" } });
  await audit("kyc.automatic.verified", "User", user.id, user.id);
  return redirectToPath("/seeker?verification=verified");
}
