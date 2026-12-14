-- AlterTable
ALTER TABLE "Workspace" ADD COLUMN     "deliveryDiscount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "deliveryDiscountEndsAt" TIMESTAMP(3);
