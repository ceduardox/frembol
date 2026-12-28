-- AlterTable
ALTER TABLE "expenses" ADD COLUMN     "documentNumber" TEXT,
ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'operating',
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'posted',
ADD COLUMN     "supplier" TEXT,
ADD COLUMN     "voidReason" TEXT,
ADD COLUMN     "voidedAt" TIMESTAMP(3),
ADD COLUMN     "voidedById" TEXT;

-- AlterTable
ALTER TABLE "stock_movements" ADD COLUMN     "expenseId" TEXT,
ADD COLUMN     "unitCostAfter" DOUBLE PRECISION,
ADD COLUMN     "unitCostBefore" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "expense_items" (
    "id" TEXT NOT NULL,
    "expenseId" TEXT NOT NULL,
    "inventoryPartId" TEXT,
    "name" TEXT NOT NULL,
    "partNumber" TEXT,
    "category" TEXT,
    "unit" TEXT,
    "quantity" DOUBLE PRECISION NOT NULL,
    "unitCost" DOUBLE PRECISION NOT NULL,
    "totalCost" DOUBLE PRECISION NOT NULL,
    "costMode" TEXT,
    "quantityBefore" DOUBLE PRECISION,
    "unitCostBefore" DOUBLE PRECISION,
    "unitCostAfter" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expense_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "expense_items_expenseId_idx" ON "expense_items"("expenseId");

-- CreateIndex
CREATE INDEX "expense_items_inventoryPartId_idx" ON "expense_items"("inventoryPartId");

-- CreateIndex
CREATE INDEX "expenses_organizationId_kind_date_idx" ON "expenses"("organizationId", "kind", "date");

-- CreateIndex
CREATE INDEX "stock_movements_expenseId_idx" ON "stock_movements"("expenseId");

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "expenses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_items" ADD CONSTRAINT "expense_items_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "expenses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_items" ADD CONSTRAINT "expense_items_inventoryPartId_fkey" FOREIGN KEY ("inventoryPartId") REFERENCES "inventory_parts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
