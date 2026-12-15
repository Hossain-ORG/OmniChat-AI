-- AlterTable
ALTER TABLE "Workspace" ADD COLUMN     "aiCanEditOrders" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "orderChangeHandoffMessage" TEXT;
