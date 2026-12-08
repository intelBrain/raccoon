-- AlterTable
ALTER TABLE "Project" ADD COLUMN "budgetMinMinor" INTEGER;
ALTER TABLE "Project" ADD COLUMN "budgetMaxMinor" INTEGER;

-- AlterTable
ALTER TABLE "ProjectApplication" ADD COLUMN "quoteMinor" INTEGER;
