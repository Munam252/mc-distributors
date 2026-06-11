-- AlterTable
ALTER TABLE "invoices" ADD COLUMN     "due_date" DATE,
ADD COLUMN     "tax_amount" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "parties" ADD COLUMN     "filer" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "gst" TEXT,
ADD COLUMN     "license_expiry" DATE,
ADD COLUMN     "license_no" TEXT,
ADD COLUMN     "nic" TEXT,
ADD COLUMN     "ntn" TEXT,
ADD COLUMN     "region" TEXT;

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "code" TEXT,
ADD COLUMN     "manufacturer" TEXT,
ADD COLUMN     "manufacturer_code" TEXT,
ADD COLUMN     "trade_price" DECIMAL(12,2);
