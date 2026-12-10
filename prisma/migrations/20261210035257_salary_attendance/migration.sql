-- AlterTable
ALTER TABLE "salary_profiles" ADD COLUMN     "dailyRate" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "salary_attendance" (
    "id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "salary_attendance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "salary_attendance_organizationId_date_idx" ON "salary_attendance"("organizationId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "salary_attendance_profileId_date_key" ON "salary_attendance"("profileId", "date");

-- AddForeignKey
ALTER TABLE "salary_attendance" ADD CONSTRAINT "salary_attendance_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "salary_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salary_attendance" ADD CONSTRAINT "salary_attendance_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
