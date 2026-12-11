-- CreateEnum
CREATE TYPE "GoalClipStatus" AS ENUM ('PENDING', 'APPROVED', 'REMOVED');

-- CreateEnum
CREATE TYPE "GoalClipRoundStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateTable
CREATE TABLE "GoalClipRound" (
    "id" TEXT NOT NULL,
    "weekKey" TEXT NOT NULL,
    "status" "GoalClipRoundStatus" NOT NULL DEFAULT 'OPEN',
    "opensAt" TIMESTAMP(3) NOT NULL,
    "closesAt" TIMESTAMP(3) NOT NULL,
    "winnerClipId" TEXT,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GoalClipRound_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GoalClip" (
    "id" TEXT NOT NULL,
    "weekKey" TEXT NOT NULL,
    "publicId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "secureUrl" TEXT NOT NULL,
    "posterUrl" TEXT,
    "bytes" INTEGER NOT NULL,
    "durationSeconds" DOUBLE PRECISION NOT NULL,
    "format" TEXT NOT NULL,
    "title" TEXT,
    "description" TEXT,
    "matchId" TEXT,
    "teamId" TEXT,
    "status" "GoalClipStatus" NOT NULL DEFAULT 'PENDING',
    "consentAttestedAt" TIMESTAMP(3),
    "uploadedById" TEXT NOT NULL,
    "approvedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GoalClip_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GoalClipVote" (
    "id" TEXT NOT NULL,
    "clipId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "weekKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GoalClipVote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GoalClipRound_weekKey_key" ON "GoalClipRound"("weekKey");

-- CreateIndex
CREATE INDEX "GoalClipRound_status_closesAt_idx" ON "GoalClipRound"("status", "closesAt");

-- CreateIndex
CREATE INDEX "GoalClipRound_winnerClipId_idx" ON "GoalClipRound"("winnerClipId");

-- CreateIndex
CREATE UNIQUE INDEX "GoalClip_publicId_key" ON "GoalClip"("publicId");

-- CreateIndex
CREATE INDEX "GoalClip_weekKey_status_idx" ON "GoalClip"("weekKey", "status");

-- CreateIndex
CREATE INDEX "GoalClip_matchId_idx" ON "GoalClip"("matchId");

-- CreateIndex
CREATE INDEX "GoalClip_teamId_idx" ON "GoalClip"("teamId");

-- CreateIndex
CREATE INDEX "GoalClip_uploadedById_idx" ON "GoalClip"("uploadedById");

-- CreateIndex
CREATE INDEX "GoalClip_approvedById_idx" ON "GoalClip"("approvedById");

-- CreateIndex
CREATE UNIQUE INDEX "GoalClipVote_weekKey_userId_key" ON "GoalClipVote"("weekKey", "userId");

-- CreateIndex
CREATE INDEX "GoalClipVote_clipId_idx" ON "GoalClipVote"("clipId");

-- CreateIndex
CREATE INDEX "GoalClipVote_userId_idx" ON "GoalClipVote"("userId");

-- AddForeignKey
ALTER TABLE "GoalClipRound" ADD CONSTRAINT "GoalClipRound_winnerClipId_fkey" FOREIGN KEY ("winnerClipId") REFERENCES "GoalClip"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoalClip" ADD CONSTRAINT "GoalClip_weekKey_fkey" FOREIGN KEY ("weekKey") REFERENCES "GoalClipRound"("weekKey") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoalClip" ADD CONSTRAINT "GoalClip_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoalClip" ADD CONSTRAINT "GoalClip_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoalClip" ADD CONSTRAINT "GoalClip_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoalClip" ADD CONSTRAINT "GoalClip_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoalClipVote" ADD CONSTRAINT "GoalClipVote_clipId_fkey" FOREIGN KEY ("clipId") REFERENCES "GoalClip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoalClipVote" ADD CONSTRAINT "GoalClipVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
