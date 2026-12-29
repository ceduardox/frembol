/*
  Warnings:

  - You are about to drop the `expense_people` table. Its rows are merged into payment_recipients first:
    existing recipients keep receiving payments (canReceive=true) and people who spend gain canSpend=true.
*/

-- AlterTable
ALTER TABLE "payment_recipients" ADD COLUMN     "canReceive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "canSpend" BOOLEAN NOT NULL DEFAULT false;

-- Merge expense people into the shared people list before dropping the old table.
INSERT INTO "payment_recipients" ("id", "name", "isActive", "organizationId", "canReceive", "canSpend", "createdAt", "updatedAt")
SELECT ep."id", ep."name", ep."isActive", ep."organizationId", false, true, ep."createdAt", ep."updatedAt"
FROM "expense_people" ep
WHERE NOT EXISTS (
  SELECT 1 FROM "payment_recipients" pr
  WHERE pr."organizationId" = ep."organizationId"
    AND lower(pr."name") = lower(ep."name")
)
ON CONFLICT ("organizationId", "name") DO NOTHING;

UPDATE "payment_recipients" pr
SET "canSpend" = true
FROM "expense_people" ep
WHERE pr."organizationId" = ep."organizationId"
  AND lower(pr."name") = lower(ep."name");

-- DropForeignKey
ALTER TABLE "expense_people" DROP CONSTRAINT "expense_people_organizationId_fkey";

-- DropTable
DROP TABLE "expense_people";
