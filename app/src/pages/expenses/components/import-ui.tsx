import { useRef, useState, type DragEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FileScan, Sparkles, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { usePermission } from "@/hooks/use-permission";
import { useUploadImport } from "@/features/expenses/hooks/use-expenses";
import type { InvoiceImportAi, LedgerImportStatus } from "@/features/expenses/interfaces/expenses.interfaces";
import { ImportStatusOptions } from "@/config/constants/dropdowns/expenses/expenses.options";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { cn } from "@/lib/utils";
import { Routes } from "@/routes/routes";

/** Receipts are photos or scans: AI reads PDF, PNG, JPEG, GIF and WebP; other files are stored and typed in by hand. */
export const IMPORT_ACCEPT = "application/pdf,image/png,image/jpeg,image/gif,image/webp,image/*,.heic,.heif";

const tone: Record<LedgerImportStatus, BadgeVariant> = { UPLOADED: "neutral", PROCESSING: "info", PENDING_REVIEW: "warning", APPROVED: "success", REJECTED: "neutral", DUPLICATE: "violet", FAILED: "danger" };
export const ImportStatusBadge = ({ status }: { status: LedgerImportStatus }) => <Badge variant={tone[status]} dot>{getDropdownOptionLabel(ImportStatusOptions, status)}</Badge>;

/** Confidence 0–100 as a coloured chip (green ≥ 90, amber ≥ 75, red below). */
export function Confidence({ value }: { value: number | string | null | undefined }) {
    if (value === null || value === undefined || value === "") return <span className="text-muted-foreground">—</span>;
    const n = Math.round(Number(value));
    return <span className={cn("rounded px-1.5 py-0.5 text-xs font-medium tabular", n >= 90 ? "bg-success-soft text-success" : n >= 75 ? "bg-warning-soft text-warning" : "bg-danger-soft text-danger")}>{n}%</span>;
}

/** Why AI reading is unavailable, with the way to fix it; nothing when it works. */
export function AiNotice({ ai }: { ai: InvoiceImportAi | undefined }) {
    const canIntegrations = usePermission("organizations.integrations.read");
    if (!ai || (ai.enabled && ai.configured)) return null;
    return (
        <div className="mb-4 flex items-start gap-3 rounded-lg border border-border bg-info-soft px-4 py-3 text-[13px] text-foreground">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-info" />
            <div>
                <div className="font-medium">AI reading is not available</div>
                <div className="text-muted-foreground">
                    {!ai.enabled
                        ? <>AI features are turned off in <Link to={Routes.expenses.categories} className="text-info hover:underline">Categories &amp; settings</Link>. Files are still stored and you enter the values by hand.</>
                        : <>Connect your organization's OpenAI or Anthropic key to read invoices automatically. {canIntegrations ? <Link to={Routes.admin.integrations} className="text-info hover:underline">Open Integrations</Link> : "Ask an admin to connect one in Admin → Integrations."} Until then, files are stored and you enter the values by hand.</>}
                </div>
            </div>
        </div>
    );
}

/** Drop zone + button that uploads each file as an import. Goes to the review screen when a single file is uploaded. */
export function ImportDropzone({ compact }: { compact?: boolean }) {
    const upload = useUploadImport();
    const navigate = useNavigate();
    const input = useRef<HTMLInputElement>(null);
    const [over, setOver] = useState(false);
    const send = (files: File[]) => {
        if (!files.length) return;
        files.forEach((file) => upload.mutate({ file }, { onSuccess: (imp) => { if (files.length === 1) navigate(Routes.expenses.import(imp.id)); } }));
    };
    const onDrop = (e: DragEvent) => { e.preventDefault(); setOver(false); send(Array.from(e.dataTransfer.files ?? [])); };
    const picker = <input ref={input} type="file" accept={IMPORT_ACCEPT} multiple hidden onChange={(e) => { send(Array.from(e.target.files ?? [])); e.target.value = ""; }} />;
    if (compact) return <>{picker}<Button loading={upload.isPending} onClick={() => input.current?.click()}><Upload /> Upload invoice or receipt</Button></>;
    return (
        <div
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={onDrop}
            className={cn("mb-4 flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-6 text-center transition-colors", over ? "border-primary bg-accent" : "border-border-strong bg-card")}
        >
            {picker}
            <FileScan className="size-6 text-muted-foreground" />
            <div className="text-[13px] text-foreground">Drop supplier invoices, receipts or bills here (PDF, JPG, PNG)</div>
            <div className="text-xs text-muted-foreground">Customer invoices from Billing are booked automatically and are not uploaded.</div>
            <Button size="sm" variant="outline" loading={upload.isPending} onClick={() => input.current?.click()}><Upload /> Choose files</Button>
        </div>
    );
}
