-- 02 §9 — configurable deal types replace the free-text deal_type.
CREATE TABLE "crm_deal_types" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "crm_deal_types_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "crm_deal_types_organization_id_slug_key" ON "crm_deal_types"("organization_id", "slug");
ALTER TABLE "crm_deal_types" ADD CONSTRAINT "crm_deal_types_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "crm_deals" DROP COLUMN "deal_type";
ALTER TABLE "crm_deals" ADD COLUMN "deal_type_id" TEXT;
ALTER TABLE "crm_deals" ADD CONSTRAINT "crm_deals_deal_type_id_fkey" FOREIGN KEY ("deal_type_id") REFERENCES "crm_deal_types"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Leads: follow-ups are FOLLOW_UP activities; the lead's own follow-up date is gone. Country on leads and contacts.
ALTER TABLE "crm_leads" DROP COLUMN "next_follow_up_at";
ALTER TABLE "crm_leads" ADD COLUMN "country" TEXT;
ALTER TABLE "crm_contacts" ADD COLUMN "country" TEXT;

-- 17 §12 — vault entries of a CRM contact.
ALTER TABLE "vault_entries" ADD COLUMN "contact_id" TEXT;
CREATE INDEX "vault_entries_contact_id_idx" ON "vault_entries"("contact_id");
ALTER TABLE "vault_entries" ADD CONSTRAINT "vault_entries_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "crm_contacts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
