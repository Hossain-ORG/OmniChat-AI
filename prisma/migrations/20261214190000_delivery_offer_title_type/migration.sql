-- CreateEnum
CREATE TYPE "DiscountType" AS ENUM ('AMOUNT', 'PERCENT');

-- AlterTable
ALTER TABLE "Workspace" ADD COLUMN     "deliveryOfferTitle" TEXT,
ADD COLUMN     "deliveryDiscountType" "DiscountType" NOT NULL DEFAULT 'AMOUNT';
