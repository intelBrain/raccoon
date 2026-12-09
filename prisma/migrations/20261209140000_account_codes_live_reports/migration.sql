ALTER TABLE "User" ADD COLUMN "accountCode" TEXT;

-- One-time codes for accounts created before public IDs existed.
-- New accounts are issued in application code from a CSPRNG.
DO $$
DECLARE
  rec RECORD;
  alphabet CONSTANT text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  candidate text;
  source text;
  i int;
  n int;
BEGIN
  FOR rec IN SELECT id FROM "User" WHERE "accountCode" IS NULL LOOP
    LOOP
      source := md5(rec.id || clock_timestamp()::text || random()::text || random()::text);
      candidate := '';
      FOR i IN 1..12 LOOP
        n := 1 + (get_byte(decode(substr(source, (i - 1) * 2 + 1, 2), 'hex'), 0) % 32);
        candidate := candidate || substr(alphabet, n, 1);
      END LOOP;
      EXIT WHEN NOT EXISTS (SELECT 1 FROM "User" WHERE "accountCode" = candidate);
    END LOOP;
    UPDATE "User" SET "accountCode" = candidate WHERE id = rec.id;
  END LOOP;
END $$;

CREATE UNIQUE INDEX "User_accountCode_key" ON "User"("accountCode");

CREATE TABLE "ReportSignature" (
    "id" TEXT NOT NULL,
    "signature" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "letterhead" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "generatedAt" TIMESTAMP(3) NOT NULL,
    "ownerUserId" TEXT,
    "livePath" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReportSignature_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LiveWorkbook" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "ownerUserId" TEXT NOT NULL,
    "signatureId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    CONSTRAINT "LiveWorkbook_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LiveWorkbook_token_key" ON "LiveWorkbook"("token");
CREATE UNIQUE INDEX "LiveWorkbook_signatureId_key" ON "LiveWorkbook"("signatureId");
CREATE INDEX "LiveWorkbook_ownerUserId_scope_idx" ON "LiveWorkbook"("ownerUserId", "scope");

ALTER TABLE "LiveWorkbook" ADD CONSTRAINT "LiveWorkbook_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LiveWorkbook" ADD CONSTRAINT "LiveWorkbook_signatureId_fkey" FOREIGN KEY ("signatureId") REFERENCES "ReportSignature"("id") ON DELETE CASCADE ON UPDATE CASCADE;
