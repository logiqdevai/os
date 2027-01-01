-- A credential stays in the vault (under its company) when its CRM contact is deleted.
ALTER TABLE "vault_entries" DROP CONSTRAINT "vault_entries_contact_id_fkey";
ALTER TABLE "vault_entries" ADD CONSTRAINT "vault_entries_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "crm_contacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
