-- AlterEnum
ALTER TYPE "PointType" ADD VALUE IF NOT EXISTS 'XP';

-- AlterEnum
ALTER TYPE "PointSourceType" ADD VALUE IF NOT EXISTS 'ADMIN_ADJUSTMENT';
ALTER TYPE "PointSourceType" ADD VALUE IF NOT EXISTS 'BADGE';
ALTER TYPE "PointSourceType" ADD VALUE IF NOT EXISTS 'ACHIEVEMENT';
ALTER TYPE "PointSourceType" ADD VALUE IF NOT EXISTS 'FANTA_REWARD';

-- AlterEnum
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'ECONOMY_LEVEL_UPDATE';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'ECONOMY_ADMIN_ADJUSTMENT';

-- CreateEnum
CREATE TYPE "RewardEventKind" AS ENUM ('XP_LP', 'LEVEL_UP', 'BADGE');

-- AlterTable
ALTER TABLE "Mission" ADD COLUMN IF NOT EXISTS "rewardXp" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Mission" ADD COLUMN IF NOT EXISTS "rewardLp" INTEGER NOT NULL DEFAULT 0;

UPDATE "Mission"
SET "rewardLp" = "rewardPoints"
WHERE "rewardLp" = 0 AND "rewardPoints" <> 0;

-- AlterTable
ALTER TABLE "Reward" ADD COLUMN IF NOT EXISTS "startsAt" TIMESTAMP(3);
ALTER TABLE "Reward" ADD COLUMN IF NOT EXISTS "endsAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "EconomyRewardConfig" ADD COLUMN IF NOT EXISTS "rewardXp" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "EconomyRewardConfig" ADD COLUMN IF NOT EXISTS "maxPerUser" INTEGER;
ALTER TABLE "EconomyRewardConfig" ADD COLUMN IF NOT EXISTS "cooldownSeconds" INTEGER;
ALTER TABLE "EconomyRewardConfig" ADD COLUMN IF NOT EXISTS "startsAt" TIMESTAMP(3);
ALTER TABLE "EconomyRewardConfig" ADD COLUMN IF NOT EXISTS "endsAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "EconomyConfigHistory" ADD COLUMN IF NOT EXISTS "oldXp" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "EconomyConfigHistory" ADD COLUMN IF NOT EXISTS "newXp" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "UserXPBalance" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "xp" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "UserXPBalance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EconomyLevel" (
    "id" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "xpRequired" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "badgeId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "EconomyLevel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EconomyFantaRewardRule" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "scope" TEXT NOT NULL DEFAULT 'MATCHDAY',
    "placement" INTEGER,
    "topN" INTEGER,
    "rewardXp" INTEGER NOT NULL DEFAULT 0,
    "rewardLp" INTEGER NOT NULL DEFAULT 0,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "EconomyFantaRewardRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RewardEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "RewardEventKind" NOT NULL,
    "xpDelta" INTEGER NOT NULL DEFAULT 0,
    "lpDelta" INTEGER NOT NULL DEFAULT 0,
    "levelFrom" INTEGER,
    "levelTo" INTEGER,
    "title" TEXT NOT NULL,
    "sourceKey" TEXT,
    "readAt" TIMESTAMP(3),
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RewardEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EconomyAdjustment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "xpDelta" INTEGER NOT NULL DEFAULT 0,
    "lpDelta" INTEGER NOT NULL DEFAULT 0,
    "reason" TEXT NOT NULL,
    "pointTransactionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EconomyAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UserXPBalance_userId_key" ON "UserXPBalance"("userId");
CREATE INDEX "UserXPBalance_xp_idx" ON "UserXPBalance"("xp");

CREATE UNIQUE INDEX "EconomyLevel_level_key" ON "EconomyLevel"("level");
CREATE INDEX "EconomyLevel_active_sortOrder_idx" ON "EconomyLevel"("active", "sortOrder");
CREATE INDEX "EconomyLevel_badgeId_idx" ON "EconomyLevel"("badgeId");

CREATE UNIQUE INDEX "EconomyFantaRewardRule_key_key" ON "EconomyFantaRewardRule"("key");
CREATE INDEX "EconomyFantaRewardRule_enabled_scope_idx" ON "EconomyFantaRewardRule"("enabled", "scope");

CREATE UNIQUE INDEX "RewardEvent_idempotencyKey_key" ON "RewardEvent"("idempotencyKey");
CREATE INDEX "RewardEvent_userId_readAt_createdAt_idx" ON "RewardEvent"("userId", "readAt", "createdAt");
CREATE INDEX "RewardEvent_sourceKey_userId_createdAt_idx" ON "RewardEvent"("sourceKey", "userId", "createdAt");

CREATE INDEX "EconomyAdjustment_userId_createdAt_idx" ON "EconomyAdjustment"("userId", "createdAt");
CREATE INDEX "EconomyAdjustment_actorId_createdAt_idx" ON "EconomyAdjustment"("actorId", "createdAt");

-- AddForeignKey
ALTER TABLE "UserXPBalance" ADD CONSTRAINT "UserXPBalance_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EconomyLevel" ADD CONSTRAINT "EconomyLevel_badgeId_fkey" FOREIGN KEY ("badgeId") REFERENCES "Badge"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "RewardEvent" ADD CONSTRAINT "RewardEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EconomyAdjustment" ADD CONSTRAINT "EconomyAdjustment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EconomyAdjustment" ADD CONSTRAINT "EconomyAdjustment_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill XP from lifetime earned LP. Spending LP does not reduce lifetimeEarned.
INSERT INTO "UserXPBalance" ("id", "userId", "xp", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, "userId", "lifetimeEarned", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "UserLPBalance"
ON CONFLICT ("userId") DO NOTHING;

-- Seed default level thresholds (previously hardcoded requiredLP).
INSERT INTO "EconomyLevel" ("id", "level", "xpRequired", "name", "active", "sortOrder", "createdAt", "updatedAt")
VALUES
  (gen_random_uuid()::text, 1, 0, 'Livello 1', true, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 2, 250, 'Livello 2', true, 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 3, 500, 'Livello 3', true, 3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 4, 1000, 'Livello 4', true, 4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 5, 1750, 'Livello 5', true, 5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 6, 2750, 'Livello 6', true, 6, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 7, 4000, 'Livello 7', true, 7, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 8, 5500, 'Livello 8', true, 8, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 9, 7500, 'Livello 9', true, 9, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 10, 10000, 'Livello 10', true, 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("level") DO NOTHING;

-- Predispose badge source as disabled with zero rewards.
INSERT INTO "EconomyRewardConfig" ("id", "key", "title", "description", "category", "rewardXp", "rewardLp", "enabled", "createdAt", "updatedAt")
VALUES (
  gen_random_uuid()::text,
  'badge.unlocked',
  'Badge sbloccato',
  'XP/LP assegnati quando un badge viene sbloccato. Disattivato finché non viene configurato.',
  'badge',
  0,
  0,
  false,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("key") DO NOTHING;
