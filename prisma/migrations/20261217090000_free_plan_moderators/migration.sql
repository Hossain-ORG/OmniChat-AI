-- Free plan moderator limit (super admin setting). Was a hard-coded 5.
ALTER TABLE "PlatformBillingSetting" ADD COLUMN "freePlanMaxModerators" INTEGER NOT NULL DEFAULT 3;
