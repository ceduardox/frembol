-- Distinguish cash purchases from credit purchases while keeping old rows cash.
ALTER TABLE "expenses" ADD COLUMN     "purchaseType" TEXT NOT NULL DEFAULT 'cash';
