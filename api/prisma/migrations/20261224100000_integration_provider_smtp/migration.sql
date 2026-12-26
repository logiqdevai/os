-- Organizations can connect their own SMTP server as an email provider (01 §157).
ALTER TYPE "IntegrationProvider" ADD VALUE 'SMTP' AFTER 'RESEND';
