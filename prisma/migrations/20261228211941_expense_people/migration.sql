-- CreateTable
CREATE TABLE "expense_people" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "organizationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expense_people_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "expense_people_organizationId_isActive_idx" ON "expense_people"("organizationId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "expense_people_organizationId_name_key" ON "expense_people"("organizationId", "name");

-- AddForeignKey
ALTER TABLE "expense_people" ADD CONSTRAINT "expense_people_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
