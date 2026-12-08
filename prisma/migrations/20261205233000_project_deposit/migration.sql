ALTER TABLE "ProjectEscrow" ADD COLUMN "depositMinor" INTEGER;
ALTER TABLE "ProjectEscrow" ADD COLUMN "depositStatus" TEXT;
ALTER TABLE "ProjectEscrow" ADD COLUMN "depositRef" TEXT;
CREATE UNIQUE INDEX "ProjectEscrow_depositRef_key" ON "ProjectEscrow"("depositRef");
