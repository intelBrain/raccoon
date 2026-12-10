-- CreateIndex
CREATE INDEX "Job_status_deletedAt_createdAt_idx" ON "Job"("status", "deletedAt", "createdAt");

-- CreateIndex
CREATE INDEX "Job_employerId_status_idx" ON "Job"("employerId", "status");

-- CreateIndex
CREATE INDEX "Application_jobId_stage_idx" ON "Application"("jobId", "stage");

-- CreateIndex
CREATE INDEX "Connection_seekerId_jobId_idx" ON "Connection"("seekerId", "jobId");
