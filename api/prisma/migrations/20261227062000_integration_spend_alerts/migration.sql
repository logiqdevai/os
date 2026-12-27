-- Spend-limit alerts (80% / 100%) already sent this month per integration connection.
ALTER TABLE "integration_connections" ADD COLUMN "spend_alert_month" DATE,
ADD COLUMN "spend_alert_percent" INTEGER;
