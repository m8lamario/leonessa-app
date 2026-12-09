-- CreateTable
CREATE TABLE "DailyChallengeClaim" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "dayKey" TEXT NOT NULL,
    "pointTransactionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DailyChallengeClaim_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DailyChallengeClaim_pointTransactionId_key" ON "DailyChallengeClaim"("pointTransactionId");

-- CreateIndex
CREATE INDEX "DailyChallengeClaim_userId_dayKey_idx" ON "DailyChallengeClaim"("userId", "dayKey");

-- CreateIndex
CREATE INDEX "DailyChallengeClaim_slug_dayKey_idx" ON "DailyChallengeClaim"("slug", "dayKey");

-- CreateIndex
CREATE UNIQUE INDEX "DailyChallengeClaim_userId_slug_dayKey_key" ON "DailyChallengeClaim"("userId", "slug", "dayKey");

-- CreateIndex
CREATE INDEX "MatchPrediction_userId_updatedAt_idx" ON "MatchPrediction"("userId", "updatedAt");

-- AddForeignKey
ALTER TABLE "DailyChallengeClaim" ADD CONSTRAINT "DailyChallengeClaim_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyChallengeClaim" ADD CONSTRAINT "DailyChallengeClaim_pointTransactionId_fkey" FOREIGN KEY ("pointTransactionId") REFERENCES "PointTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;
