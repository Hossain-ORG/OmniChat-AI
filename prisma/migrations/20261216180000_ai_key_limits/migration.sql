-- Optional per-key rate limits (RPM, RPD, TPM, TPD) and today's use, see src/lib/ai-keys.ts.

-- AlterTable
ALTER TABLE "AiProviderKey" ADD COLUMN     "rpmLimit" INTEGER,
ADD COLUMN     "rpdLimit" INTEGER,
ADD COLUMN     "tpmLimit" INTEGER,
ADD COLUMN     "tpdLimit" INTEGER,
ADD COLUMN     "dayKey" TEXT,
ADD COLUMN     "dayRequests" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "dayTokens" INTEGER NOT NULL DEFAULT 0;
