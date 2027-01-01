import { useState } from "react";
import { Link } from "react-router-dom";
import { FileScan, MoreHorizontal, RotateCcw, Trash2 } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { DataTable, TableToolbar, type DataTableColumn } from "@/components/ui/data-table";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { useListParams } from "@/hooks/use-list-params";
import { useDeleteImport, useImportAction, useImports } from "@/features/expenses/hooks/use-expenses";
import type { InvoiceImport, LedgerImportStatus } from "@/features/expenses/interfaces/expenses.interfaces";
import { formatDate, formatMoney } from "@/lib/format";
import { AiNotice, Confidence, ImportDropzone, ImportStatusBadge } from "../components/import-ui";
import { Routes } from "@/routes/routes";

const TABS: { id: string; label: string; status?: LedgerImportStatus }[] = [
    { id: "all", label: "All" }, { id: "PENDING_REVIEW", label: "To review", status: "PENDING_REVIEW" }, { id: "FAILED", label: "Manual entry", status: "FAILED" }, { id: "DUPLICATE", label: "Duplicates", status: "DUPLICATE" },
];

/**
 * /expenses/imports — supplier invoices and receipts read by the organization's AI key, verified by a person.
 * @perm finance.invoice_imports.review · approving into a record also needs finance.expenses.create / finance.income.create
 * @api GET /ledger/imports?status=&q= · POST /ledger/imports (multipart "file") · POST /ledger/imports/:id/retry · DELETE /ledger/imports/:id
 * @mcp finance_invoice_imports_read · finance_invoice_imports_upload · finance_invoice_imports_retry
 * @states loading · empty · reading (polls) · failed (manual entry, retry) · AI not configured / turned off (notice)
 * @audit ledger.import.uploaded · ledger.import.extracted · ledger.import.extraction_failed · ledger.import.duplicate_detected · ledger.import.deleted
 */
export default function ImportsPage() {
    const { params, setPage, search, setSearch, filters, setFilter } = useListParams();
    const q = useImports(params);
    const act = useImportAction();
    const remove = useDeleteImport();
    const [discarding, setDiscarding] = useState<InvoiceImport | null>(null);
    const counts = q.data?.counts ?? {};
    const columns: DataTableColumn<InvoiceImport>[] = [
        { key: "file", header: "File", cell: (i) => <div className="min-w-0"><div className="truncate font-medium text-foreground">{i.file_name ?? "File"}</div><div className="truncate text-xs text-muted-foreground">{i.record_type === "INCOME" ? "Income" : "Expense"} · {formatDate(i.created_at)}</div></div> },
        { key: "status", header: "Status", cell: (i) => <ImportStatusBadge status={i.status} /> },
        { key: "supplier", header: "Supplier", cell: (i) => i.matched_company?.name ?? i.supplier_name ?? "—", hideBelow: "md" },
        { key: "number", header: "Invoice no.", cell: (i) => i.invoice_number ?? "—", hideBelow: "lg" },
        { key: "gross", header: "Gross", cell: (i) => (i.gross_amount !== null ? <span className="tabular">{formatMoney(i.gross_amount, i.currency ?? undefined)}</span> : "—"), className: "text-right", headerClassName: "text-right" },
        { key: "confidence", header: "Confidence", cell: (i) => <Confidence value={i.confidence} />, hideBelow: "lg" },
        {
            key: "result", header: "Result", hideBelow: "md",
            cell: (i) => i.ledger_record ? <Link to={Routes.expenses.record(i.ledger_record.id)} className="text-info hover:underline" onClick={(e) => e.stopPropagation()}>{i.ledger_record.number}</Link>
                : i.status === "FAILED" ? <span className="line-clamp-2 text-xs text-danger">{i.error}</span>
                    : i.duplicate_of_record ? <span className="text-xs text-muted-foreground">same as {i.duplicate_of_record.number}</span> : "—",
        },
        {
            key: "actions", header: "", className: "w-10",
            cell: (i) => (i.status === "APPROVED" || i.status === "PROCESSING" ? null : (
                <DropdownMenu>
                    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Actions for ${i.file_name ?? "import"}`} onClick={(e) => e.stopPropagation()}><MoreHorizontal /></Button></DropdownMenuTrigger>
                    <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                        {i.status !== "REJECTED" && <DropdownMenuItem onSelect={() => act.mutate({ id: i.id, action: "retry" })}><RotateCcw /> Read again with AI</DropdownMenuItem>}
                        <DropdownMenuItem className="text-danger" onSelect={() => setDiscarding(i)}><Trash2 /> Discard</DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            )),
        },
    ];
    return (
        <Page>
            <PageHeader title="Invoice imports" description="Supplier invoices and receipts read by AI, verified by a person before they are booked." actions={<ImportDropzone compact />} />
            <AiNotice ai={q.data?.ai} />
            <ImportDropzone />
            <Tabs value={filters.status ?? "all"} onValueChange={(v) => setFilter("status", v)}>
                <TabsList>
                    {TABS.map((t) => <TabsTrigger key={t.id} value={t.id}>{t.label}{t.status && counts[t.status] ? <span className="ml-1.5 text-xs text-muted-foreground tabular">{counts[t.status]}</span> : null}</TabsTrigger>)}
                </TabsList>
            </Tabs>
            <TableToolbar search={search} onSearch={setSearch} placeholder="Search file, supplier, invoice number…" />
            <DataTable columns={columns} data={q.data?.data} rowKey={(i) => i.id} loading={q.isFetching && !q.data} error={q.error} onRetry={() => q.refetch()} pagination={q.data?.pagination} onPageChange={setPage} rowHref={(i) => Routes.expenses.import(i.id)}
                empty={{ icon: FileScan, title: "No invoice imports", description: "Upload a supplier invoice or receipt to start." }} />
            <ConfirmationDialog
                isOpen={!!discarding}
                onClose={() => setDiscarding(null)}
                title="Discard import?"
                description={discarding ? `${discarding.file_name ?? "The file"} is removed from imports. The file stays in Files.` : ""}
                confirmText="Discard"
                variant="destructive"
                onConfirm={() => { if (discarding) remove.mutate(discarding.id); setDiscarding(null); }}
            />
        </Page>
    );
}
