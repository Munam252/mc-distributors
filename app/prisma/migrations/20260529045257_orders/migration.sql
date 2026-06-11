-- Salesman + Order workflow tables.

-- 1. Enum
CREATE TYPE "OrderStatus" AS ENUM ('BOOKED', 'APPROVED', 'DISPATCHED', 'DELIVERED', 'CANCELLED');

-- 2. Orders header
CREATE TABLE "orders" (
    "id"                TEXT          NOT NULL,
    "order_no"          TEXT          NOT NULL,
    "party_id"          TEXT          NOT NULL,
    "salesman_id"       TEXT          NOT NULL,
    "status"            "OrderStatus" NOT NULL DEFAULT 'BOOKED',
    "notes"             TEXT,
    "booked_at"         TIMESTAMP(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approved_at"       TIMESTAMP(3),
    "approved_by_id"    TEXT,
    "dispatched_at"     TIMESTAMP(3),
    "dispatched_by_id"  TEXT,
    "delivered_at"      TIMESTAMP(3),
    "cancelled_at"      TIMESTAMP(3),
    "cancelled_by_id"   TEXT,
    "cancel_reason"     TEXT,
    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "orders_order_no_key"     ON "orders"("order_no");
CREATE        INDEX "orders_status_idx"       ON "orders"("status");
CREATE        INDEX "orders_party_id_idx"     ON "orders"("party_id");
CREATE        INDEX "orders_salesman_id_idx"  ON "orders"("salesman_id");
CREATE        INDEX "orders_booked_at_idx"    ON "orders"("booked_at");

ALTER TABLE "orders" ADD CONSTRAINT "orders_party_id_fkey"          FOREIGN KEY ("party_id")          REFERENCES "parties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_salesman_id_fkey"       FOREIGN KEY ("salesman_id")       REFERENCES "users"("id")   ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_approved_by_id_fkey"    FOREIGN KEY ("approved_by_id")    REFERENCES "users"("id")   ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_dispatched_by_id_fkey"  FOREIGN KEY ("dispatched_by_id")  REFERENCES "users"("id")   ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_cancelled_by_id_fkey"   FOREIGN KEY ("cancelled_by_id")   REFERENCES "users"("id")   ON DELETE SET NULL ON UPDATE CASCADE;

-- 3. Order items
CREATE TABLE "order_items" (
    "id"         TEXT    NOT NULL,
    "order_id"   TEXT    NOT NULL,
    "product_id" TEXT    NOT NULL,
    "qty"        INTEGER NOT NULL,
    "rate"       DECIMAL(12,2) NOT NULL,
    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "order_items_order_id_idx"   ON "order_items"("order_id");
CREATE INDEX "order_items_product_id_idx" ON "order_items"("product_id");

ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_fkey"   FOREIGN KEY ("order_id")   REFERENCES "orders"("id")   ON DELETE CASCADE  ON UPDATE CASCADE;
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 4. Invoice.order_id (nullable + unique). All existing rows are NULL → no duplicates possible.
ALTER TABLE "invoices" ADD COLUMN "order_id" TEXT;
CREATE UNIQUE INDEX "invoices_order_id_key" ON "invoices"("order_id");
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;
