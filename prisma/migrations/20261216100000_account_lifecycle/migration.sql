-- Account lifecycle: one workspace per email, soft account deletion, one welcome bonus per email / page.
-- See docs/next-module-account-lifecycle.md

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'DELETION_PENDING', 'DELETED');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "deletionRequestedAt" TIMESTAMP(3),
ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "lastActiveAt" TIMESTAMP(3),
ADD COLUMN     "maxWorkspaces" INTEGER;

-- AlterTable
ALTER TABLE "Workspace" ADD COLUMN     "deletionRequestedAt" TIMESTAMP(3),
ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "FreeCreditClaim" (
    "emailKey" TEXT NOT NULL,
    "workspaceId" TEXT,
    "amount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FreeCreditClaim_pkey" PRIMARY KEY ("emailKey")
);

-- CreateTable
CREATE TABLE "FreeCreditPageClaim" (
    "pageKey" TEXT NOT NULL,
    "workspaceId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FreeCreditPageClaim_pkey" PRIMARY KEY ("pageKey")
);

-- Backfill: every owner whose workspace got the welcome bonus has used their email's claim.
-- Same rules as emailKey() in src/lib/email-key.ts: lower-case, drop "+tag", gmail dots removed.
INSERT INTO "FreeCreditClaim" ("emailKey", "workspaceId", "amount", "createdAt")
SELECT DISTINCT ON (k.key) k.key, k."workspaceId", k.amount, k."createdAt"
FROM (
  SELECT
    CASE WHEN split_part(lower(u.email), '@', 2) IN ('gmail.com', 'googlemail.com')
      THEN replace(regexp_replace(split_part(lower(u.email), '@', 1), '\+.*$', ''), '.', '') || '@gmail.com'
      ELSE regexp_replace(split_part(lower(u.email), '@', 1), '\+.*$', '') || '@' || split_part(lower(u.email), '@', 2)
    END AS key,
    m."workspaceId", t.amount, t."createdAt"
  FROM "Membership" m
  JOIN "User" u ON u.id = m."userId"
  JOIN "CreditTransaction" t ON t."workspaceId" = m."workspaceId" AND t.type = 'BONUS'
  WHERE m.role = 'OWNER'
) k
ORDER BY k.key, k."createdAt"
ON CONFLICT DO NOTHING;

-- Backfill: every connected Facebook Page / Instagram account has brought its bonus already.
INSERT INTO "FreeCreditPageClaim" ("pageKey", "workspaceId", "createdAt")
SELECT c.type::text || ':' || c."externalId", c."workspaceId", c."createdAt"
FROM "Channel" c
WHERE c.type IN ('MESSENGER', 'INSTAGRAM') AND c."externalId" IS NOT NULL
ON CONFLICT DO NOTHING;
