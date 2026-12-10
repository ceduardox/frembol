-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "receivedBy" TEXT;

-- CreateTable
CREATE TABLE "payment_recipients" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "organizationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_recipients_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payment_recipients_organizationId_isActive_idx" ON "payment_recipients"("organizationId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "payment_recipients_organizationId_name_key" ON "payment_recipients"("organizationId", "name");

-- AddForeignKey
ALTER TABLE "payment_recipients" ADD CONSTRAINT "payment_recipients_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
