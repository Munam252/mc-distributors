-- Promote Manufacturer from a free-text field on Product to its own entity.
-- Existing distinct (manufacturer, manufacturer_code) values are migrated into the new table
-- and Product.manufacturer_id points at the resulting row.

-- 1. Create the new table
CREATE TABLE "manufacturers" (
    "id"                  TEXT NOT NULL,
    "name"                TEXT NOT NULL,
    "code"                TEXT,
    "phone"               TEXT,
    "email"               TEXT,
    "address"             TEXT,
    "ntn"                 TEXT,
    "stn"                 TEXT,
    "license_no"          TEXT,
    "license_expiry"      DATE,
    "payment_terms_days"  INTEGER NOT NULL DEFAULT 30,
    "notes"               TEXT,
    "active"              BOOLEAN NOT NULL DEFAULT true,
    "created_at"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"          TIMESTAMP(3) NOT NULL,
    CONSTRAINT "manufacturers_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "manufacturers_name_idx" ON "manufacturers"("name");

-- 2. Add the FK column on products (nullable so the ADD succeeds)
ALTER TABLE "products" ADD COLUMN "manufacturer_id" TEXT;

-- 3. Populate manufacturers from distinct existing values on products
--    gen_random_uuid() needs the pgcrypto extension (already installed in
--    Postgres 16). If missing on some setups, swap for an alternative.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

INSERT INTO "manufacturers" ("id", "name", "code", "updated_at")
SELECT
  gen_random_uuid()::text,
  p."manufacturer",
  MAX(p."manufacturer_code"),
  CURRENT_TIMESTAMP
FROM "products" p
WHERE p."manufacturer" IS NOT NULL AND p."manufacturer" <> ''
GROUP BY p."manufacturer";

-- 4. Backfill products.manufacturer_id from the new table
UPDATE "products" p
   SET "manufacturer_id" = m."id"
  FROM "manufacturers" m
 WHERE m."name" = p."manufacturer";

-- 5. Add the FK constraint + index
CREATE INDEX "products_manufacturer_id_idx" ON "products"("manufacturer_id");
ALTER TABLE "products"
  ADD CONSTRAINT "products_manufacturer_id_fkey"
  FOREIGN KEY ("manufacturer_id") REFERENCES "manufacturers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 6. Drop the now-redundant text columns
ALTER TABLE "products" DROP COLUMN "manufacturer";
ALTER TABLE "products" DROP COLUMN "manufacturer_code";
