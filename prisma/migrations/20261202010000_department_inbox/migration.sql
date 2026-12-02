CREATE TABLE "DepartmentInboxMessage" (
  "id" TEXT NOT NULL,
  "department" TEXT NOT NULL,
  "toAddress" TEXT NOT NULL,
  "fromAddress" TEXT NOT NULL,
  "senderName" TEXT,
  "subject" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "providerMessageId" TEXT,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "readAt" TIMESTAMP(3),
  CONSTRAINT "DepartmentInboxMessage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DepartmentInboxMessage_providerMessageId_key"
  ON "DepartmentInboxMessage"("providerMessageId");
CREATE INDEX "DepartmentInboxMessage_department_receivedAt_idx"
  ON "DepartmentInboxMessage"("department", "receivedAt");
CREATE INDEX "DepartmentInboxMessage_department_readAt_idx"
  ON "DepartmentInboxMessage"("department", "readAt");
