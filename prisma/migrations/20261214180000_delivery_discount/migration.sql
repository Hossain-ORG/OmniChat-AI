-- CreateEnum
CREATE TYPE "DiscountType" AS ENUM ('AMOUNT', 'PERCENT');

-- AlterTable
ALTER TABLE "Workspace" ADD COLUMN     "deliveryOfferTitle" TEXT,
ADD COLUMN     "deliveryDiscountType" "DiscountType" NOT NULL DEFAULT 'AMOUNT',
ADD COLUMN     "deliveryDiscount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "deliveryDiscountEndsAt" TIMESTAMP(3);
