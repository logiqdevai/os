-- 08 Billing: partial write-offs. Each write-off is its own row; invoices.written_off_amount stays as their sum.
CREATE TABLE "invoice_write_offs" (
    "id" TEXT NOT NULL,
    "invoice_id" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "written_off_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_membership_id" TEXT,

    CONSTRAINT "invoice_write_offs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "invoice_write_offs_invoice_id_written_off_at_idx" ON "invoice_write_offs"("invoice_id", "written_off_at");

ALTER TABLE "invoice_write_offs" ADD CONSTRAINT "invoice_write_offs_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
