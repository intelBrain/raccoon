CREATE TABLE "DepartmentLoginIdentity" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "department" TEXT NOT NULL,
  "createdById" TEXT,
  "accountUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "assignedAt" TIMESTAMP(3),
  CONSTRAINT "DepartmentLoginIdentity_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DepartmentLoginIdentity_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id")
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "DepartmentLoginIdentity_accountUserId_fkey"
    FOREIGN KEY ("accountUserId") REFERENCES "User"("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "DepartmentLoginIdentity_email_key"
  ON "DepartmentLoginIdentity"("email");
CREATE UNIQUE INDEX "DepartmentLoginIdentity_accountUserId_key"
  ON "DepartmentLoginIdentity"("accountUserId");
CREATE INDEX "DepartmentLoginIdentity_department_accountUserId_idx"
  ON "DepartmentLoginIdentity"("department", "accountUserId");

INSERT INTO "DepartmentLoginIdentity"
  ("id", "email", "name", "department", "accountUserId", "createdAt", "assignedAt")
SELECT
  'legacy-dept-login-' || "id",
  "email",
  "name",
  "department",
  "id",
  "createdAt",
  "createdAt"
FROM "User"
WHERE "role" = 'admin'
  AND "department" IS NOT NULL
  AND "deletedAt" IS NULL;
