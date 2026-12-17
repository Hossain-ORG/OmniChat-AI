-- Online credit purchases paid through RFC Pay (bKash / Nagad / Rocket).
CREATE TYPE "CreditOrderStatus" AS ENUM ('PENDING', 'PAID');

CREATE TABLE "CreditOrder" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "packageId" TEXT,
    "packageName" TEXT NOT NULL,
    "amountBdt" INTEGER NOT NULL,
    "credits" INTEGER NOT NULL,
    "status" "CreditOrderStatus" NOT NULL DEFAULT 'PENDING',
    "paymentIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "flaggedPaymentIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "paidPaymentId" TEXT,
    "method" TEXT,
    "trxId" TEXT,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CreditOrder_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CreditOrder_workspaceId_createdAt_idx" ON "CreditOrder"("workspaceId", "createdAt");

ALTER TABLE "CreditOrder" ADD CONSTRAINT "CreditOrder_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CreditOrder" ADD CONSTRAINT "CreditOrder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CreditOrder" ADD CONSTRAINT "CreditOrder_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "CreditPackage"("id") ON DELETE SET NULL ON UPDATE CASCADE;
