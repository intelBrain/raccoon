-- AlterTable
ALTER TABLE "SeekerProfile" ADD COLUMN "careerStage" TEXT NOT NULL DEFAULT 'professional';

-- AlterTable
ALTER TABLE "Job" ADD COLUMN "openToFirstProject" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Project" ADD COLUMN "teamSize" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "Project" ADD COLUMN "paymentSplit" TEXT NOT NULL DEFAULT 'leader';
ALTER TABLE "Project" ADD COLUMN "experienceFit" TEXT NOT NULL DEFAULT 'any';
ALTER TABLE "Project" ADD COLUMN "showTeamNames" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "PortfolioItem" ADD COLUMN "teamLabel" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "ProjectTeamMember" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'member',
    "status" TEXT NOT NULL DEFAULT 'invited',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProjectTeamMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamOutcomeCredit" (
    "id" TEXT NOT NULL,
    "portfolioItemId" TEXT NOT NULL,
    "seekerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeamOutcomeCredit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProjectTeamMember_projectId_userId_key" ON "ProjectTeamMember"("projectId", "userId");
CREATE INDEX "ProjectTeamMember_userId_status_idx" ON "ProjectTeamMember"("userId", "status");
CREATE UNIQUE INDEX "TeamOutcomeCredit_portfolioItemId_seekerId_key" ON "TeamOutcomeCredit"("portfolioItemId", "seekerId");
CREATE INDEX "TeamOutcomeCredit_seekerId_idx" ON "TeamOutcomeCredit"("seekerId");

-- AddForeignKey
ALTER TABLE "ProjectTeamMember" ADD CONSTRAINT "ProjectTeamMember_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProjectTeamMember" ADD CONSTRAINT "ProjectTeamMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TeamOutcomeCredit" ADD CONSTRAINT "TeamOutcomeCredit_portfolioItemId_fkey" FOREIGN KEY ("portfolioItemId") REFERENCES "PortfolioItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TeamOutcomeCredit" ADD CONSTRAINT "TeamOutcomeCredit_seekerId_fkey" FOREIGN KEY ("seekerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
