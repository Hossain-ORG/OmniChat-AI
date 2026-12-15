-- AlterTable
ALTER TABLE "Workspace" ADD COLUMN     "commentReplyCasual" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "commentLike" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "commentAutoHide" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "aiReadImages" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "aiReadVoice" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "mutedNotifications" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "Comment" ADD COLUMN     "hidden" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "hiddenReason" TEXT,
ADD COLUMN     "liked" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "Comment_workspaceId_hidden_idx" ON "Comment"("workspaceId", "hidden");
