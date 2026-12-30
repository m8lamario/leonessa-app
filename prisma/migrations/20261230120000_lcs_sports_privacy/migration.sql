-- Blocco 5 PR A: integrazione LegaCalcioStudenti (additiva, nessun drop/rename).

ALTER TYPE "MatchManagedBy" ADD VALUE IF NOT EXISTS 'LCS';
ALTER TYPE "MatchEventSource" ADD VALUE IF NOT EXISTS 'LCS';

ALTER TABLE "Competition" ADD COLUMN IF NOT EXISTS "externalCompetitionId" TEXT;
ALTER TABLE "Competition" ADD COLUMN IF NOT EXISTS "externalEditionId" TEXT;
ALTER TABLE "Competition" ADD COLUMN IF NOT EXISTS "externalSource" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Competition_externalCompetitionId_key" ON "Competition"("externalCompetitionId");

ALTER TABLE "Team" ADD COLUMN IF NOT EXISTS "externalTeamId" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "Team_externalTeamId_key" ON "Team"("externalTeamId");

ALTER TABLE "TeamMember" ADD COLUMN IF NOT EXISTS "externalPlayerId" TEXT;
ALTER TABLE "TeamMember" ADD COLUMN IF NOT EXISTS "lcsPosition" TEXT;
ALTER TABLE "TeamMember" ADD COLUMN IF NOT EXISTS "lcsDisplayLabel" TEXT;
ALTER TABLE "TeamMember" ADD COLUMN IF NOT EXISTS "lcsFullName" TEXT;
ALTER TABLE "TeamMember" ADD COLUMN IF NOT EXISTS "lcsInitials" TEXT;
ALTER TABLE "TeamMember" ADD COLUMN IF NOT EXISTS "profileAllowed" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "TeamMember" ADD COLUMN IF NOT EXISTS "statsAllowed" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "TeamMember" ADD COLUMN IF NOT EXISTS "photoAllowed" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "TeamMember" ADD COLUMN IF NOT EXISTS "fullSurnameAllowed" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "TeamMember" ADD COLUMN IF NOT EXISTS "lcsVisibilityVersion" INTEGER;
ALTER TABLE "TeamMember" ADD COLUMN IF NOT EXISTS "lcsVisibilityConfirmedAt" TIMESTAMP(3);
ALTER TABLE "TeamMember" ADD COLUMN IF NOT EXISTS "erasedAt" TIMESTAMP(3);
ALTER TABLE "TeamMember" ADD COLUMN IF NOT EXISTS "fantasyRoleOverride" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS "TeamMember_externalPlayerId_key" ON "TeamMember"("externalPlayerId");
CREATE INDEX IF NOT EXISTS "TeamMember_erasedAt_idx" ON "TeamMember"("erasedAt");

CREATE TABLE IF NOT EXISTS "ExternalMatchday" (
    "id" TEXT NOT NULL,
    "competitionId" TEXT NOT NULL,
    "externalMatchdayId" TEXT NOT NULL,
    "phaseId" TEXT,
    "phaseKind" TEXT,
    "number" INTEGER NOT NULL,
    "label" TEXT,
    "status" TEXT NOT NULL,
    "accessPolicy" TEXT,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "sourceVersion" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExternalMatchday_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ExternalMatchday_externalMatchdayId_key" ON "ExternalMatchday"("externalMatchdayId");
CREATE INDEX IF NOT EXISTS "ExternalMatchday_competitionId_number_idx" ON "ExternalMatchday"("competitionId", "number");
CREATE INDEX IF NOT EXISTS "ExternalMatchday_status_startsAt_idx" ON "ExternalMatchday"("status", "startsAt");

ALTER TABLE "Match" ADD COLUMN IF NOT EXISTS "externalMatchId" TEXT;
ALTER TABLE "Match" ADD COLUMN IF NOT EXISTS "externalMatchdayId" TEXT;
ALTER TABLE "Match" ADD COLUMN IF NOT EXISTS "lcsVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Match" ADD COLUMN IF NOT EXISTS "homePenaltyScore" INTEGER;
ALTER TABLE "Match" ADD COLUMN IF NOT EXISTS "awayPenaltyScore" INTEGER;

CREATE UNIQUE INDEX IF NOT EXISTS "Match_externalMatchId_key" ON "Match"("externalMatchId");
CREATE INDEX IF NOT EXISTS "Match_externalMatchdayId_idx" ON "Match"("externalMatchdayId");

ALTER TABLE "MatchEvent" ADD COLUMN IF NOT EXISTS "externalEventId" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "MatchEvent_externalEventId_key" ON "MatchEvent"("externalEventId");

ALTER TABLE "FantasyMatchday" ADD COLUMN IF NOT EXISTS "externalMatchdayId" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "FantasyMatchday_externalMatchdayId_key" ON "FantasyMatchday"("externalMatchdayId");

CREATE TABLE IF NOT EXISTS "LcsWebhookEvent" (
    "eventId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "aggregateId" TEXT,
    "sourceVersion" INTEGER,
    "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LcsWebhookEvent_pkey" PRIMARY KEY ("eventId")
);

CREATE INDEX IF NOT EXISTS "LcsWebhookEvent_kind_processedAt_idx" ON "LcsWebhookEvent"("kind", "processedAt");

CREATE TABLE IF NOT EXISTS "LcsReplayNonce" (
    "nonce" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LcsReplayNonce_pkey" PRIMARY KEY ("nonce")
);

CREATE INDEX IF NOT EXISTS "LcsReplayNonce_expiresAt_idx" ON "LcsReplayNonce"("expiresAt");

CREATE TABLE IF NOT EXISTS "LcsSyncCursor" (
    "id" TEXT NOT NULL,
    "competitionId" TEXT NOT NULL,
    "lastMatchdaysAt" TIMESTAMP(3),
    "lastMatchesAt" TIMESTAMP(3),
    "lastRosterAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LcsSyncCursor_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "LcsSyncCursor_competitionId_key" ON "LcsSyncCursor"("competitionId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ExternalMatchday_competitionId_fkey'
  ) THEN
    ALTER TABLE "ExternalMatchday"
      ADD CONSTRAINT "ExternalMatchday_competitionId_fkey"
      FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Match_externalMatchdayId_fkey'
  ) THEN
    ALTER TABLE "Match"
      ADD CONSTRAINT "Match_externalMatchdayId_fkey"
      FOREIGN KEY ("externalMatchdayId") REFERENCES "ExternalMatchday"("externalMatchdayId") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'FantasyMatchday_externalMatchdayId_fkey'
  ) THEN
    ALTER TABLE "FantasyMatchday"
      ADD CONSTRAINT "FantasyMatchday_externalMatchdayId_fkey"
      FOREIGN KEY ("externalMatchdayId") REFERENCES "ExternalMatchday"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'LcsSyncCursor_competitionId_fkey'
  ) THEN
    ALTER TABLE "LcsSyncCursor"
      ADD CONSTRAINT "LcsSyncCursor_competitionId_fkey"
      FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
