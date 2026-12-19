-- Per-user language (emails, push), member quiet hours, business hours, daily credit limit,
-- low-credit threshold and English package names.
ALTER TABLE "User" ADD COLUMN "uiLanguage" TEXT NOT NULL DEFAULT 'bn';

ALTER TABLE "Membership" ADD COLUMN "quietHoursStart" INTEGER;
ALTER TABLE "Membership" ADD COLUMN "quietHoursEnd" INTEGER;

ALTER TABLE "Workspace" ADD COLUMN "aiHoursEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Workspace" ADD COLUMN "aiHoursStart" INTEGER NOT NULL DEFAULT 540;
ALTER TABLE "Workspace" ADD COLUMN "aiHoursEnd" INTEGER NOT NULL DEFAULT 1320;
ALTER TABLE "Workspace" ADD COLUMN "offHoursMessage" TEXT;
ALTER TABLE "Workspace" ADD COLUMN "dailyCreditLimit" INTEGER;
ALTER TABLE "Workspace" ADD COLUMN "lowCreditThreshold" INTEGER NOT NULL DEFAULT 30;

ALTER TABLE "CreditPackage" ADD COLUMN "nameEn" TEXT;
