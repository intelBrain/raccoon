-- CreateTable
CREATE TABLE "SuccessFee" (
    "id" TEXT NOT NULL,
    "seekerId" TEXT NOT NULL,
    "employerId" TEXT NOT NULL,
    "targetKind" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "paidMinor" INTEGER NOT NULL,
    "feeMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'due',
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SuccessFee_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN "successFeeId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "SuccessFee_seekerId_targetKind_targetId_key" ON "SuccessFee"("seekerId", "targetKind", "targetId");

-- CreateIndex
CREATE INDEX "SuccessFee_seekerId_status_idx" ON "SuccessFee"("seekerId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_successFeeId_key" ON "Payment"("successFeeId");

-- AddForeignKey
ALTER TABLE "SuccessFee" ADD CONSTRAINT "SuccessFee_seekerId_fkey" FOREIGN KEY ("seekerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_successFeeId_fkey" FOREIGN KEY ("successFeeId") REFERENCES "SuccessFee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
