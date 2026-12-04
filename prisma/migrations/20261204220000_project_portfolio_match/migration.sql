-- AlterTable
ALTER TABLE "Project" ADD COLUMN "deadlineAt" TIMESTAMP(3);
ALTER TABLE "Project" ADD COLUMN "employerOutcomeNote" TEXT;
ALTER TABLE "Project" ADD COLUMN "seekerOutcomeNote" TEXT;

-- AlterTable
ALTER TABLE "ProjectApplication" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'applied';
ALTER TABLE "ProjectApplication" ADD COLUMN "invitedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "PortfolioItem" ADD COLUMN "outcomeSummary" TEXT NOT NULL DEFAULT '';

-- CreateIndex
CREATE INDEX "PortfolioItem_completedAt_idx" ON "PortfolioItem"("completedAt");
