-- CreateTable
CREATE TABLE "RaccoonMailbox" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "purpose" TEXT NOT NULL DEFAULT 'business_identity',
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RaccoonMailbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RaccoonMailbox_address_key" ON "RaccoonMailbox"("address");
CREATE INDEX "RaccoonMailbox_userId_kind_idx" ON "RaccoonMailbox"("userId", "kind");

-- AddForeignKey
ALTER TABLE "RaccoonMailbox" ADD CONSTRAINT "RaccoonMailbox_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
