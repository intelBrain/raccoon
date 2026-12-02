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

  await prisma.user.update({
    where: { id: user.id },
    data: { kycStatus: "pending" },
  });
  await audit("seeker.kyc.requested", "User", user.id, user.id);
  return redirectToPath("/seeker?verification=pending");
}
