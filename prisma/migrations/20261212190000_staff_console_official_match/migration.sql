-- CreateEnum
CREATE TYPE "MatchManagedBy" AS ENUM ('ESL', 'STAFF');

-- CreateEnum
CREATE TYPE "MatchEventSource" AS ENUM ('ESL', 'STAFF');

-- CreateEnum
CREATE TYPE "MatchSide" AS ENUM ('HOME', 'AWAY');

-- AlterTable
ALTER TABLE "Match" ADD COLUMN "managedBy" "MatchManagedBy" NOT NULL DEFAULT 'ESL';
ALTER TABLE "Match" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Match" ADD COLUMN "rankingHeldAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "MatchEvent" ADD COLUMN "source" "MatchEventSource" NOT NULL DEFAULT 'ESL';
ALTER TABLE "MatchEvent" ADD COLUMN "teamSide" "MatchSide";
ALTER TABLE "MatchEvent" ADD COLUMN "voidedAt" TIMESTAMP(3);
ALTER TABLE "MatchEvent" ADD COLUMN "createdById" TEXT;
ALTER TABLE "MatchEvent" ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE INDEX "MatchEvent_matchId_voidedAt_idx" ON "MatchEvent"("matchId", "voidedAt");

-- CreateIndex
CREATE INDEX "MatchEvent_createdById_idx" ON "MatchEvent"("createdById");

-- AddForeignKey
ALTER TABLE "MatchEvent" ADD CONSTRAINT "MatchEvent_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "OfficialMatchMutation" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "clientMutationId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "resultVersion" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OfficialMatchMutation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OfficialMatchMutation_matchId_clientMutationId_key" ON "OfficialMatchMutation"("matchId", "clientMutationId");

-- CreateIndex
CREATE INDEX "OfficialMatchMutation_matchId_idx" ON "OfficialMatchMutation"("matchId");

-- CreateIndex
CREATE INDEX "OfficialMatchMutation_actorId_idx" ON "OfficialMatchMutation"("actorId");

-- AddForeignKey
ALTER TABLE "OfficialMatchMutation" ADD CONSTRAINT "OfficialMatchMutation_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficialMatchMutation" ADD CONSTRAINT "OfficialMatchMutation_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "TeamMember" ALTER COLUMN "userId" DROP NOT NULL;
ALTER TABLE "TeamMember" ADD COLUMN "firstName" TEXT;
ALTER TABLE "TeamMember" ADD COLUMN "lastName" TEXT;
