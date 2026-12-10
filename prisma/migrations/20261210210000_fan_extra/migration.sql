-- CreateEnum
CREATE TYPE "FanWeekStatus" AS ENUM ('OPEN', 'CLOSED', 'EMPTY', 'AWAITING_ADMIN');

-- CreateEnum
CREATE TYPE "MatchMvpPollStatus" AS ENUM ('OPEN', 'CLOSED', 'SKIPPED', 'AWAITING_ADMIN');

-- CreateEnum
CREATE TYPE "FanCandidateSource" AS ENUM ('EVENTS', 'ADMIN');

-- AlterEnum
ALTER TYPE "PointSourceType" ADD VALUE IF NOT EXISTS 'WEEKLY_FAN';

-- AlterTable
ALTER TABLE "Match" ADD COLUMN "finishedAt" TIMESTAMP(3);

-- Backfill: already-finished matches get a closed MVP window (updatedAt, not a live fischio).
UPDATE "Match"
SET "finishedAt" = "updatedAt"
WHERE "status" = 'FINISHED' AND "finishedAt" IS NULL;

-- CreateTable
CREATE TABLE "FanWeek" (
    "id" TEXT NOT NULL,
    "weekKey" TEXT NOT NULL,
    "status" "FanWeekStatus" NOT NULL DEFAULT 'OPEN',
    "opensAt" TIMESTAMP(3) NOT NULL,
    "closesAt" TIMESTAMP(3) NOT NULL,
    "winnerPlayerId" TEXT,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FanWeek_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FanWeekCandidate" (
    "id" TEXT NOT NULL,
    "fanWeekId" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "goals" INTEGER NOT NULL DEFAULT 0,
    "assists" INTEGER NOT NULL DEFAULT 0,
    "yellowCards" INTEGER NOT NULL DEFAULT 0,
    "redCards" INTEGER NOT NULL DEFAULT 0,
    "eventPoints" INTEGER NOT NULL DEFAULT 0,
    "jerseyNumber" INTEGER,
    "fantasyRole" TEXT NOT NULL,
    "schoolShortName" TEXT NOT NULL,
    "schoolPrimaryColor" TEXT,
    "initials" TEXT NOT NULL,
    "teamName" TEXT NOT NULL,
    "source" "FanCandidateSource" NOT NULL DEFAULT 'EVENTS',

    CONSTRAINT "FanWeekCandidate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FanWeekVote" (
    "id" TEXT NOT NULL,
    "fanWeekId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FanWeekVote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatchMvpPoll" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "status" "MatchMvpPollStatus" NOT NULL DEFAULT 'OPEN',
    "opensAt" TIMESTAMP(3) NOT NULL,
    "closesAt" TIMESTAMP(3) NOT NULL,
    "winnerPlayerId" TEXT,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MatchMvpPoll_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatchMvpCandidate" (
    "id" TEXT NOT NULL,
    "pollId" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "eventPoints" INTEGER NOT NULL DEFAULT 0,
    "goals" INTEGER NOT NULL DEFAULT 0,
    "yellowCards" INTEGER NOT NULL DEFAULT 0,
    "redCards" INTEGER NOT NULL DEFAULT 0,
    "jerseyNumber" INTEGER,
    "fantasyRole" TEXT NOT NULL,
    "schoolShortName" TEXT NOT NULL,
    "schoolPrimaryColor" TEXT,
    "initials" TEXT NOT NULL,
    "teamName" TEXT NOT NULL,
    "source" "FanCandidateSource" NOT NULL DEFAULT 'EVENTS',

    CONSTRAINT "MatchMvpCandidate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatchMvpVote" (
    "id" TEXT NOT NULL,
    "pollId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MatchMvpVote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatchSupportVote" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "choice" "MatchPredictionChoice" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MatchSupportVote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FanWeek_weekKey_key" ON "FanWeek"("weekKey");

-- CreateIndex
CREATE INDEX "FanWeek_status_closesAt_idx" ON "FanWeek"("status", "closesAt");

-- CreateIndex
CREATE INDEX "FanWeek_winnerPlayerId_idx" ON "FanWeek"("winnerPlayerId");

-- CreateIndex
CREATE INDEX "FanWeekCandidate_playerId_idx" ON "FanWeekCandidate"("playerId");

-- CreateIndex
CREATE UNIQUE INDEX "FanWeekCandidate_fanWeekId_playerId_key" ON "FanWeekCandidate"("fanWeekId", "playerId");

-- CreateIndex
CREATE INDEX "FanWeekVote_fanWeekId_playerId_idx" ON "FanWeekVote"("fanWeekId", "playerId");

-- CreateIndex
CREATE INDEX "FanWeekVote_userId_idx" ON "FanWeekVote"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "FanWeekVote_fanWeekId_userId_key" ON "FanWeekVote"("fanWeekId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "MatchMvpPoll_matchId_key" ON "MatchMvpPoll"("matchId");

-- CreateIndex
CREATE INDEX "MatchMvpPoll_status_closesAt_idx" ON "MatchMvpPoll"("status", "closesAt");

-- CreateIndex
CREATE INDEX "MatchMvpPoll_winnerPlayerId_idx" ON "MatchMvpPoll"("winnerPlayerId");

-- CreateIndex
CREATE INDEX "MatchMvpCandidate_playerId_idx" ON "MatchMvpCandidate"("playerId");

-- CreateIndex
CREATE UNIQUE INDEX "MatchMvpCandidate_pollId_playerId_key" ON "MatchMvpCandidate"("pollId", "playerId");

-- CreateIndex
CREATE INDEX "MatchMvpVote_pollId_playerId_idx" ON "MatchMvpVote"("pollId", "playerId");

-- CreateIndex
CREATE INDEX "MatchMvpVote_userId_idx" ON "MatchMvpVote"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "MatchMvpVote_pollId_userId_key" ON "MatchMvpVote"("pollId", "userId");

-- CreateIndex
CREATE INDEX "MatchSupportVote_matchId_choice_idx" ON "MatchSupportVote"("matchId", "choice");

-- CreateIndex
CREATE INDEX "MatchSupportVote_userId_idx" ON "MatchSupportVote"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "MatchSupportVote_userId_matchId_key" ON "MatchSupportVote"("userId", "matchId");

-- CreateIndex
CREATE INDEX "Match_status_finishedAt_idx" ON "Match"("status", "finishedAt");

-- AddForeignKey
ALTER TABLE "FanWeek" ADD CONSTRAINT "FanWeek_winnerPlayerId_fkey" FOREIGN KEY ("winnerPlayerId") REFERENCES "TeamMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FanWeekCandidate" ADD CONSTRAINT "FanWeekCandidate_fanWeekId_fkey" FOREIGN KEY ("fanWeekId") REFERENCES "FanWeek"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FanWeekCandidate" ADD CONSTRAINT "FanWeekCandidate_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "TeamMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FanWeekVote" ADD CONSTRAINT "FanWeekVote_fanWeekId_fkey" FOREIGN KEY ("fanWeekId") REFERENCES "FanWeek"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FanWeekVote" ADD CONSTRAINT "FanWeekVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FanWeekVote" ADD CONSTRAINT "FanWeekVote_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "TeamMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchMvpPoll" ADD CONSTRAINT "MatchMvpPoll_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchMvpPoll" ADD CONSTRAINT "MatchMvpPoll_winnerPlayerId_fkey" FOREIGN KEY ("winnerPlayerId") REFERENCES "TeamMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchMvpCandidate" ADD CONSTRAINT "MatchMvpCandidate_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "MatchMvpPoll"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchMvpCandidate" ADD CONSTRAINT "MatchMvpCandidate_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "TeamMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchMvpVote" ADD CONSTRAINT "MatchMvpVote_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "MatchMvpPoll"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchMvpVote" ADD CONSTRAINT "MatchMvpVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchMvpVote" ADD CONSTRAINT "MatchMvpVote_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "TeamMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchSupportVote" ADD CONSTRAINT "MatchSupportVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchSupportVote" ADD CONSTRAINT "MatchSupportVote_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;
