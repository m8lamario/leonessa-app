-- AlterTable
ALTER TABLE "MatchEvent" ADD COLUMN "parentEventId" TEXT;

-- CreateIndex
CREATE INDEX "MatchEvent_parentEventId_idx" ON "MatchEvent"("parentEventId");

-- AddForeignKey
ALTER TABLE "MatchEvent" ADD CONSTRAINT "MatchEvent_parentEventId_fkey" FOREIGN KEY ("parentEventId") REFERENCES "MatchEvent"("id") ON DELETE SET NULL ON UPDATE CASCADE;
