-- AI provider key pool managed by the Super Admin (src/lib/ai-keys.ts).

-- CreateEnum
CREATE TYPE "AiKeyPurpose" AS ENUM ('ALL', 'TEXT', 'MEDIA');

-- CreateEnum
CREATE TYPE "AiKeyStatus" AS ENUM ('ACTIVE', 'LIMITED', 'INVALID');

-- CreateTable
CREATE TABLE "AiProviderKey" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "accountEmail" TEXT,
    "provider" TEXT NOT NULL,
    "model" TEXT,
    "baseUrl" TEXT,
    "purpose" "AiKeyPurpose" NOT NULL DEFAULT 'ALL',
    "priority" INTEGER NOT NULL DEFAULT 100,
    "encryptedKey" TEXT NOT NULL,
    "keyHint" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "status" "AiKeyStatus" NOT NULL DEFAULT 'ACTIVE',
    "limitedUntil" TIMESTAMP(3),
    "lastError" TEXT,
    "lastErrorAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "usageCount" INTEGER NOT NULL DEFAULT 0,
    "failCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiProviderKey_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AiProviderKey_enabled_priority_idx" ON "AiProviderKey"("enabled", "priority");
