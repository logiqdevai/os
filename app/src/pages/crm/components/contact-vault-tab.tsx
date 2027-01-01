import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NoAccessState } from "@/components/ui/states";
import { usePermissions } from "@/hooks/use-permission";
import { useVaultEntries } from "@/features/files/hooks/use-files";
import { VaultEntriesTable } from "@/components/files/vault/vault-entries-table";
import { VaultFormDialog } from "@/components/files/vault/vault-form-dialog";

const PAGE_SIZE = 20;

/**
 * Credentials of one CRM contact (17 §12 vault, filed by `contact_id`): the shared vault table, reveal and access
 * dialogs as on /files/vault. New credentials go under the contact and its company (scope CUSTOMER).
 * @perm VIEW documents.vault.read · create documents.vault.manage · reveal/access/delete as on /files/vault
 * @api GET /files/vault/entries?contact_id= · POST /files/vault/entries { contact_id }
 */
export function ContactVaultTab({ contactId, contactName }: { contactId: string; contactName: string }) {
    const p = usePermissions();
    const canRead = p.can("documents.vault.read");
    const canManage = p.can("documents.vault.manage");
    const [page, setPage] = useState(1);
    const [formOpen, setFormOpen] = useState(false);
    const entries = useVaultEntries({ contact_id: contactId, page, limit: PAGE_SIZE }, canRead);
    if (!canRead) return <NoAccessState description="Viewing credentials needs the documents.vault.read permission." />;
    return (
        <div>
            {canManage && <div className="mb-2 flex justify-end"><Button size="sm" variant="outline" onClick={() => setFormOpen(true)}><Plus /> Credential</Button></div>}
            <VaultEntriesTable
                query={entries}
                onPageChange={setPage}
                hideFor
                empty={{ title: "No credentials for this contact", description: `Store ${contactName}'s logins, API keys and SSH keys here, encrypted. Every reveal is logged.` }}
            />
            <VaultFormDialog open={formOpen} onOpenChange={setFormOpen} scope={{ contact_id: contactId }} description={`Filed under ${contactName} and their company. The secret is encrypted before it is stored.`} />
        </div>
    );
}
