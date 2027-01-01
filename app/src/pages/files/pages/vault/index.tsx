import { useState } from "react";
import { Plus } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { TableToolbar } from "@/components/ui/data-table";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useListParams } from "@/hooks/use-list-params";
import { usePermissions } from "@/hooks/use-permission";
import { VaultEntryTypeFilterOptions } from "@/config/constants/dropdowns/files/files.options";
import { useVaultEntries } from "@/features/files/hooks/use-files";
import { VaultEntriesTable } from "@/components/files/vault/vault-entries-table";
import { VaultFormDialog } from "@/components/files/vault/vault-form-dialog";

/**
 * /files/vault — encrypted credentials (17 §12). Secrets are never in lists; reveal is confirmed, audited (VaultAccessLog) and auto-hidden.
 * The table, reveal, access and form are shared with the CRM contact page (components/files/vault).
 * @perm VIEW documents.vault.read · reveal documents.vault.read (+ grant/scope) · create/delete documents.vault.manage
 * @api GET /files/vault/entries · POST /files/vault/entries · POST /files/vault/entries/:id/reveal|copy · DELETE /files/vault/entries/:id · grants: POST|DELETE /files/vault/entries/:id/grants (documents.vault.manage, or a grant with can_manage: row `can_manage`)
 */
export default function VaultPage() {
    const { params, setPage, search, setSearch, filters, setFilter } = useListParams();
    const entries = useVaultEntries(params);
    const p = usePermissions();
    const canManage = p.can("documents.vault.manage");
    const [formOpen, setFormOpen] = useState(false);

    return (
        <Page>
            <PageHeader title="Vault" description="Client and internal credentials, encrypted at rest. Every reveal and copy is logged." actions={canManage && <Button onClick={() => setFormOpen(true)}><Plus /> New credential</Button>} />
            <TableToolbar search={search} onSearch={setSearch} placeholder="Search credentials…">
                <Select value={filters.type ?? "all"} onValueChange={(v) => setFilter("type", v)}>
                    <SelectTrigger className="h-8 w-full sm:w-36" aria-label="Filter by type"><SelectValue /></SelectTrigger>
                    <SelectContent>{VaultEntryTypeFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
            </TableToolbar>
            <VaultEntriesTable
                query={entries}
                onPageChange={setPage}
                empty={{ title: search ? "No credentials match" : "The vault is empty", description: "Store hosting logins, API keys and SSH keys here instead of in chats.", action: canManage && !search ? <Button size="sm" onClick={() => setFormOpen(true)}><Plus /> New credential</Button> : undefined }}
            />
            <VaultFormDialog open={formOpen} onOpenChange={setFormOpen} />
        </Page>
    );
}
