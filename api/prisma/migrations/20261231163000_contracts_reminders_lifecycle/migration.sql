-- 04 §50, §52: reminder state for contract expiry / notice windows and obligation due dates.
ALTER TABLE "contracts" ADD COLUMN "expiry_reminded_window" INTEGER,
ADD COLUMN "notice_reminded_window" INTEGER;

ALTER TABLE "contract_obligations" ADD COLUMN "reminded_for_due_date" DATE;
