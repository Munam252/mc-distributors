-- Move from 1:1 Invoice↔Order to many-orders → one Invoice,
-- plus per-line salesman attribution on InvoiceItem.

-- 1. Add new columns (nullable so the ADDs succeed on existing rows)
ALTER TABLE "orders"        ADD COLUMN "invoice_id"  TEXT;
ALTER TABLE "invoice_items" ADD COLUMN "order_id"    TEXT;
ALTER TABLE "invoice_items" ADD COLUMN "salesman_id" TEXT;

-- 2. Backfill: every existing invoice with order_id set → flip to the new
--    direction (the corresponding order points at the invoice).
UPDATE "orders" o
   SET "invoice_id" = i.id
  FROM "invoices" i
 WHERE i."order_id" = o.id;

-- 3. Backfill: copy header-level invoice.salesman_id onto each line.
--    (Pre-consolidation, all lines of an invoice came from one salesman.)
UPDATE "invoice_items" ii
   SET "salesman_id" = i."salesman_id"
  FROM "invoices" i
 WHERE i.id = ii."invoice_id";

-- 4. Backfill: copy invoice.order_id onto each of its line items as the source order.
UPDATE "invoice_items" ii
   SET "order_id" = i."order_id"
  FROM "invoices" i
 WHERE i.id = ii."invoice_id"
   AND i."order_id" IS NOT NULL;

-- 5. Drop the now-redundant Invoice.order_id column + its unique index + FK
ALTER TABLE "invoices" DROP CONSTRAINT IF EXISTS "invoices_order_id_fkey";
DROP INDEX  IF EXISTS "invoices_order_id_key";
ALTER TABLE "invoices" DROP COLUMN "order_id";

-- 6. Indexes on the new columns
CREATE INDEX "orders_invoice_id_idx"          ON "orders"("invoice_id");
CREATE INDEX "invoice_items_order_id_idx"     ON "invoice_items"("order_id");
CREATE INDEX "invoice_items_salesman_id_idx"  ON "invoice_items"("salesman_id");

-- 7. Foreign keys for the new columns
ALTER TABLE "orders"
  ADD CONSTRAINT "orders_invoice_id_fkey"
  FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "invoice_items"
  ADD CONSTRAINT "invoice_items_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "invoice_items"
  ADD CONSTRAINT "invoice_items_salesman_id_fkey"
  FOREIGN KEY ("salesman_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
