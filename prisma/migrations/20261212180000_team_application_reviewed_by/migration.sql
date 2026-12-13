-- AlterTable
ALTER TABLE "TeamApplication" ADD COLUMN "reviewedById" TEXT;

-- CreateIndex
CREATE INDEX "TeamApplication_reviewedById_idx" ON "TeamApplication"("reviewedById");

-- AddForeignKey
ALTER TABLE "TeamApplication" ADD CONSTRAINT "TeamApplication_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
