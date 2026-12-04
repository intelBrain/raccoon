import type { Prisma } from "@prisma/client";

export function ownedKycDocuments(user: { id: string; role: string }): Prisma.KycDocumentWhereInput {
  if (user.role === "employer") {
    return {
      OR: [
        { ownerUserId: user.id },
        { ownerUserId: null, employer: { userId: user.id } },
      ],
    };
  }
  return { ownerUserId: user.id };
}
