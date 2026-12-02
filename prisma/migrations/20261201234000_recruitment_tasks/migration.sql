CREATE TABLE "RecruitmentTask" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "instructions" TEXT NOT NULL,
    "filePath" TEXT,
    "filename" TEXT,
    "mimeType" TEXT,
    "responseText" TEXT,
    "responsePath" TEXT,
    "responseFilename" TEXT,
    "responseMimeType" TEXT,
    "status" TEXT NOT NULL DEFAULT 'assigned',
    "score" INTEGER,
    "feedback" TEXT,
    "signedAt" TIMESTAMP(3),
    "signedName" TEXT,
    "dueAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "RecruitmentTask_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RecruitmentTask_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "RecruitmentTask_applicationId_createdAt_idx" ON "RecruitmentTask"("applicationId", "createdAt");
