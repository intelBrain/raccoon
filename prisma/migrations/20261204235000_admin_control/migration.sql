-- AlterTable
ALTER TABLE "User" ADD COLUMN "adminVerificationNote" TEXT;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN "opsResolvedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "ProjectEscrow" ADD COLUMN "releaseSource" TEXT;
ALTER TABLE "ProjectEscrow" ADD COLUMN "adminReleasedById" TEXT;
ALTER TABLE "ProjectEscrow" ADD COLUMN "opsResolvedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "PortfolioItem" ADD COLUMN "verificationRevoked" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "ProjectReview" ADD COLUMN "moderated" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Dispute" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "openedById" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "resolution" TEXT,
    "partialAmountMinor" INTEGER,
    "partialCurrency" TEXT,
    "alsoRelease" BOOLEAN NOT NULL DEFAULT false,
    "resolvedById" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Dispute_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Dispute_status_createdAt_idx" ON "Dispute"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Dispute_projectId_createdAt_idx" ON "Dispute"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_action_createdAt_idx" ON "AuditLog"("action", "createdAt");

-- AddForeignKey
ALTER TABLE "ProjectEscrow" ADD CONSTRAINT "ProjectEscrow_adminReleasedById_fkey" FOREIGN KEY ("adminReleasedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dispute" ADD CONSTRAINT "Dispute_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dispute" ADD CONSTRAINT "Dispute_openedById_fkey" FOREIGN KEY ("openedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dispute" ADD CONSTRAINT "Dispute_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
