-- CreateEnum
CREATE TYPE "RecoveryMode" AS ENUM ('CASH', 'ONLINE', 'CHEQUE');

-- CreateTable
CREATE TABLE "payments" (
    "id" TEXT NOT NULL,
    "party_id" TEXT NOT NULL,
    "recorded_by_id" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "mode" "RecoveryMode" NOT NULL,
    "cheque_no" TEXT,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payments_date_idx" ON "payments"("date");

-- CreateIndex
CREATE INDEX "payments_party_id_idx" ON "payments"("party_id");

-- CreateIndex
CREATE INDEX "payments_mode_idx" ON "payments"("mode");

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_party_id_fkey" FOREIGN KEY ("party_id") REFERENCES "parties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
