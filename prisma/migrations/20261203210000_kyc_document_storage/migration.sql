ALTER TABLE "KycDocument" ALTER COLUMN "employerId" DROP NOT NULL;
ALTER TABLE "KycDocument" ADD COLUMN "ownerUserId" TEXT;
ALTER TABLE "KycDocument" ADD COLUMN "storagePath" TEXT;
ALTER TABLE "KycDocument" ADD COLUMN "mimeType" TEXT;
ALTER TABLE "KycDocument" ADD COLUMN "sizeBytes" INTEGER;
CREATE INDEX "KycDocument_ownerUserId_createdAt_idx" ON "KycDocument"("ownerUserId", "createdAt");
ALTER TABLE "KycDocument" ADD CONSTRAINT "KycDocument_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
