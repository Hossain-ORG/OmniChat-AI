-- CreateEnum
CREATE TYPE "FinanceCategory" AS ENUM ('DOMAIN', 'HOSTING', 'AI_CREDIT', 'ADS', 'BANK_CHARGE', 'SOFTWARE', 'OTHER');

-- CreateEnum
CREATE TYPE "RenewalCycle" AS ENUM ('NONE', 'MONTHLY', 'QUARTERLY', 'YEARLY', 'CUSTOM');

-- CreateTable
CREATE TABLE "FinanceExpense" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" "FinanceCategory" NOT NULL,
    "vendor" TEXT,
    "amountBdt" INTEGER NOT NULL,
    "usdAmount" DOUBLE PRECISION,
    "note" TEXT,
    "paidAt" TIMESTAMP(3) NOT NULL,
    "renewCycle" "RenewalCycle" NOT NULL DEFAULT 'NONE',
    "renewsAt" TIMESTAMP(3),
    "renewedAt" TIMESTAMP(3),
    "previousId" TEXT,
    "reminded7At" TIMESTAMP(3),
    "reminded1At" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FinanceExpense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinanceIncome" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "source" TEXT,
    "amountBdt" INTEGER NOT NULL,
    "note" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FinanceIncome_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FinanceExpense_previousId_key" ON "FinanceExpense"("previousId");
CREATE INDEX "FinanceExpense_paidAt_idx" ON "FinanceExpense"("paidAt");
CREATE INDEX "FinanceExpense_category_paidAt_idx" ON "FinanceExpense"("category", "paidAt");
CREATE INDEX "FinanceExpense_renewedAt_renewsAt_idx" ON "FinanceExpense"("renewedAt", "renewsAt");
CREATE INDEX "FinanceIncome_receivedAt_idx" ON "FinanceIncome"("receivedAt");

-- AddForeignKey
ALTER TABLE "FinanceExpense" ADD CONSTRAINT "FinanceExpense_previousId_fkey" FOREIGN KEY ("previousId") REFERENCES "FinanceExpense"("id") ON DELETE SET NULL ON UPDATE CASCADE;
