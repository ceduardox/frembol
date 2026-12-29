-- Inventory purchases can be bought on credit and paid in installments.
-- Operating expenses keep their cash-on-registration behaviour.

-- CreateTable
CREATE TABLE "suppliers" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "normalizedName" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "taxId" TEXT,
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "organizationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_payments" (
    "id" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "paymentMethod" TEXT,
    "spentBy" TEXT,
    "receiptUrl" TEXT,
    "note" TEXT,
    "voidedAt" TIMESTAMP(3),
    "voidedById" TEXT,
    "voidReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT NOT NULL,
    "expenseId" TEXT NOT NULL,
    "createdById" TEXT,
    "clientRequestId" TEXT,

    CONSTRAINT "purchase_payments_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "expenses" ADD COLUMN     "dueDate" TIMESTAMP(3),
ADD COLUMN     "supplierId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "suppliers_organizationId_normalizedName_key" ON "suppliers"("organizationId", "normalizedName");

-- CreateIndex
CREATE INDEX "suppliers_organizationId_isActive_idx" ON "suppliers"("organizationId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_payments_expenseId_clientRequestId_key" ON "purchase_payments"("expenseId", "clientRequestId");

-- CreateIndex
CREATE INDEX "purchase_payments_expenseId_idx" ON "purchase_payments"("expenseId");

-- CreateIndex
CREATE INDEX "purchase_payments_organizationId_date_idx" ON "purchase_payments"("organizationId", "date");

-- CreateIndex
CREATE INDEX "purchase_payments_organizationId_voidedAt_date_idx" ON "purchase_payments"("organizationId", "voidedAt", "date");

-- CreateIndex
CREATE INDEX "expenses_organizationId_supplierId_idx" ON "expenses"("organizationId", "supplierId");

-- AddForeignKey
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_payments" ADD CONSTRAINT "purchase_payments_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_payments" ADD CONSTRAINT "purchase_payments_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_payments" ADD CONSTRAINT "purchase_payments_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "expenses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_payments" ADD CONSTRAINT "purchase_payments_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill suppliers from existing inventory purchase free-text names.
INSERT INTO "suppliers" ("id", "name", "normalizedName", "isActive", "organizationId", "createdAt", "updatedAt")
SELECT
    'sup_' || substr(md5(e."organizationId" || '|' || lower(regexp_replace(btrim(e."supplier"), '\s+', ' ', 'g'))), 1, 24),
    MIN(btrim(e."supplier")),
    lower(regexp_replace(btrim(e."supplier"), '\s+', ' ', 'g')),
    true,
    e."organizationId",
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "expenses" e
WHERE e."kind" = 'inventory_purchase'
  AND e."supplier" IS NOT NULL
  AND btrim(e."supplier") <> ''
GROUP BY e."organizationId", lower(regexp_replace(btrim(e."supplier"), '\s+', ' ', 'g'))
ON CONFLICT ("organizationId", "normalizedName") DO NOTHING;

UPDATE "expenses" e
SET "supplierId" = s."id"
FROM "suppliers" s
WHERE e."kind" = 'inventory_purchase'
  AND e."supplier" IS NOT NULL
  AND btrim(e."supplier") <> ''
  AND s."organizationId" = e."organizationId"
  AND s."normalizedName" = lower(regexp_replace(btrim(e."supplier"), '\s+', ' ', 'g'));

-- Every posted historical purchase is treated as paid on its purchase date.
-- Voided purchases never generated a cash event, so they get no payment row.
INSERT INTO "purchase_payments" (
    "id", "amount", "date", "paymentMethod", "spentBy", "receiptUrl",
    "createdAt", "updatedAt", "organizationId", "expenseId", "createdById"
)
SELECT
    'pp_' || substr(md5(e."id"), 1, 24),
    ROUND(CAST(e."amount" AS numeric), 2)::double precision,
    e."date",
    e."paymentMethod",
    e."spentBy",
    e."receiptUrl",
    e."createdAt",
    CURRENT_TIMESTAMP,
    e."organizationId",
    e."id",
    e."createdById"
FROM "expenses" e
WHERE e."kind" = 'inventory_purchase'
  AND e."status" = 'posted'
  AND NOT EXISTS (
    SELECT 1 FROM "purchase_payments" p WHERE p."expenseId" = e."id"
  );
