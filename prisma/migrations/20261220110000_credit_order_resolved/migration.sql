-- AlterTable
ALTER TABLE "CreditOrder" ADD COLUMN     "resolvedAt" TIMESTAMP(3),
ADD COLUMN     "resolvedById" TEXT,
ADD COLUMN     "resolvedNote" TEXT;

-- CreateIndex
CREATE INDEX "CreditOrder_status_updatedAt_idx" ON "CreditOrder"("status", "updatedAt");

-- AddForeignKey
ALTER TABLE "CreditOrder" ADD CONSTRAINT "CreditOrder_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
