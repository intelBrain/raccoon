-- CreateTable
CREATE TABLE "HeroPhoto" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "builtinKey" TEXT,
    "mimeType" TEXT,
    "bytes" BYTEA,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT,

    CONSTRAINT "HeroPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "HeroPhoto_builtinKey_key" ON "HeroPhoto"("builtinKey");

-- CreateIndex
CREATE INDEX "HeroPhoto_kind_createdAt_idx" ON "HeroPhoto"("kind", "createdAt");
