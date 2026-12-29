-- Seed the people list from names already recorded on expenses/purchases.
INSERT INTO "expense_people" ("id", "name", "isActive", "organizationId", "createdAt", "updatedAt")
SELECT
  'ep_' || md5("organizationId" || '|' || lower(trim("spentBy"))),
  min(trim("spentBy")),
  true,
  "organizationId",
  NOW(),
  NOW()
FROM "expenses"
WHERE "spentBy" IS NOT NULL AND trim("spentBy") <> ''
GROUP BY "organizationId", lower(trim("spentBy"))
ON CONFLICT ("organizationId", "name") DO NOTHING;
