import { useState, type ReactNode } from "react";
import { Eye, KeyRound, MoreHorizontal, Trash2, Users } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { formatDate } from "@/lib/format";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { VaultEntryTypeOptions } from "@/config/constants/dropdowns/files/files.options";
import { useDeleteVaultEntry, useRevealVaultEntry } from "@/features/files/hooks/use-files";
import type { VaultEntry } from "@/features/files/interfaces/files.interfaces";
import type { Paginated } from "@/interfaces/pagination/pagination.interface";
import { VaultGrantsDialog } from "./vault-grants-dialog";
import { VaultRevealDialog, type RevealedSecret } from "./vault-reveal-dialog";

const forLabel = (e: VaultEntry) =>
    e.contact ? [e.contact.first_name, e.contact.last_name].filter(Boolean).join(" ") : e.company?.name ?? e.project?.name ?? "Organization";

/**
 * Vault credentials with reveal (confirmed, logged, auto-hidden), access grants and delete (17 §12). Used by /files/vault
 * and the CRM contact page. Secrets are never in lists.
 * @perm VIEW documents.vault.read · reveal documents.vault.read (+ grant/scope) · access/delete: documents.vault.manage or a grant with can_manage (row `can_manage`)
 * @api POST /files/vault/entries/:id/reveal|copy · DELETE /files/vault/entries/:id · grants: POST|DELETE /files/vault/entries/:id/grants
 */
export function VaultEntriesTable({ query, onPageChange, empty, hideFor }: {
    query: { data?: Paginated<VaultEntry>; isFetching: boolean; error: unknown; refetch: () => unknown };
    onPageChange: (page: number) => void;
    empty: { title: string; description?: string; action?: ReactNode };
    /** Leave out the "For" column (the list is already about one record). */
    hideFor?: boolean;
}) {
    const remove = useDeleteVaultEntry();
    const reveal = useRevealVaultEntry();
    const [confirmReveal, setConfirmReveal] = useState<VaultEntry | null>(null);
    const [revealed, setRevealed] = useState<RevealedSecret | null>(null);
    const [deleting, setDeleting] = useState<VaultEntry | null>(null);
    const [granting, setGranting] = useState<VaultEntry | null>(null);

    const columns: DataTableColumn<VaultEntry>[] = [
        {
            key: "name",
            header: "Credential",
            cell: (e) => (
                <div className="flex min-w-0 items-center gap-2">
                    <KeyRound className="size-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                        <div className="truncate font-medium text-foreground">{e.name}</div>
                        <div className="truncate text-xs text-muted-foreground">{e.username ?? e.url ?? getDropdownOptionLabel(VaultEntryTypeOptions, e.type)}</div>
                    </div>
                </div>
            ),
        },
        { key: "type", header: "Type", cell: (e) => <Badge variant="outline">{getDropdownOptionLabel(VaultEntryTypeOptions, e.type)}</Badge>, hideBelow: "sm" },
        ...(hideFor ? [] : [{ key: "for", header: "For", cell: forLabel, hideBelow: "lg" } satisfies DataTableColumn<VaultEntry>]),
        { key: "secret", header: "Secret", cell: (e) => <code className="font-mono text-xs text-muted-foreground">{e.secret_hint ? `••••${e.secret_hint.slice(-4)}` : "—"}</code>, hideBelow: "md" },
        { key: "expires", header: "Expires", cell: (e) => (e.is_expired ? <Badge variant="danger">Expired</Badge> : e.expiring_soon ? <Badge variant="warning">{formatDate(e.expires_at)}</Badge> : e.expires_at ? formatDate(e.expires_at) : "—"), hideBelow: "lg" },
        {
            key: "actions",
            header: <span className="sr-only">Actions</span>,
            className: "w-28",
            cell: (e) => (
                <div className="flex justify-end gap-1">
                    <Button size="sm" variant="outline" onClick={() => setConfirmReveal(e)} disabled={!e.secret_hint}><Eye /> Reveal</Button>
                    {e.can_manage && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Actions for ${e.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => setGranting(e)}><Users /> Access{e._count?.grants ? ` (${e._count.grants})` : ""}</DropdownMenuItem><DropdownMenuItem className="text-danger focus:text-danger" onSelect={() => setDeleting(e)}><Trash2 /> Delete</DropdownMenuItem></DropdownMenuContent>
                        </DropdownMenu>
                    )}
                </div>
            ),
        },
    ];

    return (
        <>
            <DataTable columns={columns} data={query.data?.data} rowKey={(e) => e.id} loading={query.isFetching} error={query.error} onRetry={() => query.refetch()} pagination={query.data?.pagination} onPageChange={onPageChange} empty={{ icon: KeyRound, ...empty }} />
            <ConfirmationDialog
                isOpen={!!confirmReveal}
                onClose={() => setConfirmReveal(null)}
                title={`Reveal the secret of “${confirmReveal?.name}”?`}
                description="This is recorded in the vault access log with your name and time. The secret hides itself after a short time."
                confirmText="Reveal"
                isLoading={reveal.isPending}
                onConfirm={() => confirmReveal && reveal.mutate({ id: confirmReveal.id }, {
                    onSuccess: (r) => { setRevealed({ entry: confirmReveal, secret: r.secret, hideAt: Date.now() + (r.hide_after_seconds || 30) * 1000 }); setConfirmReveal(null); },
                    onError: () => setConfirmReveal(null),
                })}
            />
            <VaultRevealDialog revealed={revealed} onClose={() => setRevealed(null)} />
            <VaultGrantsDialog entry={granting} onClose={() => setGranting(null)} />
            <ConfirmationDialog isOpen={!!deleting} onClose={() => setDeleting(null)} title={`Delete “${deleting?.name}”?`} description="The encrypted secret is destroyed. The access log is kept." confirmText="Delete" variant="destructive" onConfirm={() => { if (deleting) remove.mutate(deleting.id); setDeleting(null); }} />
        </>
    );
}
