-- CreateEnum
CREATE TYPE "CommissionModel" AS ENUM ('FLAT', 'TIERED', 'HYBRID');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "monthly_target" DECIMAL(12,2);

-- CreateTable
CREATE TABLE "commission_config" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "active_model" "CommissionModel" NOT NULL DEFAULT 'HYBRID',
    "flat_pct" DECIMAL(5,2) NOT NULL DEFAULT 2.0,
    "tier1_min_pct" DECIMAL(5,2) NOT NULL DEFAULT 80,
    "tier1_pct" DECIMAL(5,2) NOT NULL DEFAULT 1.5,
    "tier2_min_pct" DECIMAL(5,2) NOT NULL DEFAULT 100,
    "tier2_pct" DECIMAL(5,2) NOT NULL DEFAULT 2.5,
    "tier3_min_pct" DECIMAL(5,2) NOT NULL DEFAULT 120,
    "tier3_pct" DECIMAL(5,2) NOT NULL DEFAULT 3.5,
    "hybrid_sales_pct" DECIMAL(5,2) NOT NULL DEFAULT 1.0,
    "hybrid_recovery_pct" DECIMAL(5,2) NOT NULL DEFAULT 1.0,
    "hybrid_bonus_amount" DECIMAL(12,2) NOT NULL DEFAULT 2000,
    "hybrid_bonus_min_pct" DECIMAL(5,2) NOT NULL DEFAULT 100,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "commission_config_pkey" PRIMARY KEY ("id")
);
