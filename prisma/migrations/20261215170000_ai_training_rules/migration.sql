-- CreateTable
CREATE TABLE "AiTrainingRule" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "question" TEXT,
    "rule" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiTrainingRule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AiTrainingRule_workspaceId_createdAt_idx" ON "AiTrainingRule"("workspaceId", "createdAt");

-- AddForeignKey
ALTER TABLE "AiTrainingRule" ADD CONSTRAINT "AiTrainingRule_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
