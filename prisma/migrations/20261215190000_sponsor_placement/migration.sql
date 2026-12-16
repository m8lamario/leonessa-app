-- AlterTable
ALTER TABLE "Partner" ADD COLUMN "logoPublicId" TEXT;
ALTER TABLE "Partner" ADD COLUMN "websiteUrl" TEXT;

-- CreateEnum
CREATE TYPE "SponsorPlacementSurface" AS ENUM ('MATCH_LIVE', 'SCHOOL_RANKING', 'PARTNER_PAGE', 'MVP_AWARD', 'POTW_AWARD');

-- CreateEnum
CREATE TYPE "SponsorPlacementStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateTable
CREATE TABLE "SponsorPlacement" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "competitionId" TEXT,
    "surface" "SponsorPlacementSurface" NOT NULL,
    "status" "SponsorPlacementStatus" NOT NULL DEFAULT 'DRAFT',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "label" TEXT NOT NULL DEFAULT 'Offerto da',
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SponsorPlacement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SponsorPlacement_status_surface_startsAt_idx" ON "SponsorPlacement"("status", "surface", "startsAt");

-- CreateIndex
CREATE INDEX "SponsorPlacement_partnerId_idx" ON "SponsorPlacement"("partnerId");

-- CreateIndex
CREATE INDEX "SponsorPlacement_competitionId_idx" ON "SponsorPlacement"("competitionId");

-- AddForeignKey
ALTER TABLE "SponsorPlacement" ADD CONSTRAINT "SponsorPlacement_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "Partner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SponsorPlacement" ADD CONSTRAINT "SponsorPlacement_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SponsorPlacement" ADD CONSTRAINT "SponsorPlacement_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
