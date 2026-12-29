import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ClipboardList, FileText, ListChecks, Lock, X, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePermission } from "@/hooks/use-permission";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { cn } from "@/lib/utils";
import { formatCount, formatRelative } from "@/lib/format";
import * as docs from "@/features/docs/services/docs.services";
import { useChecklists, useForms, usePages } from "@/features/docs/hooks/use-docs";
import type { RecordShare, ShareableRecordType } from "@/features/messaging/interfaces/messaging.interfaces";
import { DocIcon } from "@/pages/docs/components/doc-icons";
import { checklistKindLabel } from "@/pages/docs/components/docs-ui";

/** A record picked in the composer, with its title for the chip (the message itself stores only the reference). */
export interface PendingRecord extends RecordShare {
    title: string;
    icon?: string | null;
}

const TYPE: Record<ShareableRecordType, { label: string; icon: LucideIcon; href: (id: string) => string }> = {
    WIKI_PAGE: { label: "Doc", icon: FileText, href: (id) => `/docs/pages/${id}` },
    WIKI_CHECKLIST: { label: "Checklist", icon: ListChecks, href: (id) => `/docs/checklists/${id}` },
    CUSTOM_FORM: { label: "Form", icon: ClipboardList, href: (id) => `/docs/forms/${id}` },
};

interface CardData { title: string; icon?: string | null; meta: string[]; badge?: string; href: string; action?: { label: string; href: string } }

/** Loads the record with the reader's own permissions (12 §24): a record they cannot open shows no title. */
function useRecordCard(share: RecordShare) {
    return useQuery({
        queryKey: ["docs", "record-card", share.entity_type, share.entity_id],
        retry: false,
        staleTime: 60_000,
        queryFn: async (): Promise<CardData> => {
            const href = TYPE[share.entity_type].href(share.entity_id);
            if (share.entity_type === "WIKI_PAGE") {
                const p = await docs.getPage(share.entity_id);
                return { title: p.title || "Untitled", icon: p.icon, meta: [p.space?.name, `Updated ${formatRelative(p.updated_at)}`].filter(Boolean) as string[], href };
            }
            if (share.entity_type === "WIKI_CHECKLIST") {
                const c = await docs.getChecklist(share.entity_id);
                return { title: c.name, meta: [formatCount(c.items?.length ?? c._count?.items ?? 0, "item"), ...(c.description ? [c.description] : [])], badge: checklistKindLabel(c), href };
            }
            const f = await docs.getForm(share.entity_id);
            return {
                title: f.name, meta: [f.space?.name, f.description].filter(Boolean) as string[], badge: f.status === "PUBLISHED" ? "Open" : f.status === "CLOSED" ? "Closed" : "Draft", href,
                ...(f.status === "PUBLISHED" && { action: { label: "Fill in", href: `/docs/forms/${f.id}/fill` } }),
            };
        },
    });
}

/**
 * A shared Docs page, checklist or form inside a message: icon, title, kind, a line of context and an Open link.
 * @perm the reader's own (docs.pages.read / page access · docs.forms.read); without it the card says so, without the title
 * @api GET /docs/pages/:id · GET /docs/checklists/:id · GET /docs/forms/:id
 */
export function RecordShareCard({ share }: { share: RecordShare }) {
    const q = useRecordCard(share);
    const t = TYPE[share.entity_type];
    if (q.isPending) return <Skeleton className="h-[60px] w-full max-w-md rounded-xl" />;
    if (q.isError || !q.data) {
        return (
            <div className="flex w-full max-w-md items-center gap-3 rounded-xl border border-dashed bg-muted/30 px-3 py-2.5 text-[13px] text-muted-foreground">
                <Lock className="size-4 shrink-0" />
                <span>A shared {t.label.toLowerCase()} you don't have access to, or that was removed.</span>
            </div>
        );
    }
    const d = q.data;
    return (
        <div className="group/card flex w-full max-w-md items-center gap-3 rounded-xl border bg-card px-3 py-2.5 text-card-foreground transition hover:border-primary/40">
            <Link to={d.href} className="flex min-w-0 flex-1 items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    {share.entity_type === "WIKI_PAGE" ? <DocIcon icon={d.icon} className="size-4 text-primary" /> : <t.icon className="size-4" />}
                </span>
                <span className="min-w-0">
                    <span className="flex items-center gap-1.5">
                        <span className="truncate text-[13.5px] font-medium">{d.title}</span>
                        <Badge variant="neutral" className="shrink-0">{d.badge ?? t.label}</Badge>
                    </span>
                    {d.meta.length > 0 && <span className="block truncate text-xs text-muted-foreground">{d.meta.join(" · ")}</span>}
                </span>
            </Link>
            {d.action && <Button asChild size="sm" variant="outline" className="shrink-0"><Link to={d.action.href}>{d.action.label}</Link></Button>}
        </div>
    );
}

export function MessageRecordShares({ shares, className }: { shares: RecordShare[]; className?: string }) {
    if (!shares.length) return null;
    return <div className={cn("mt-1.5 flex flex-col gap-1.5", className)}>{shares.map((s) => <RecordShareCard key={`${s.entity_type}:${s.entity_id}`} share={s} />)}</div>;
}

/** Records picked in the composer, before sending. */
export function PendingRecordShares({ records, onRemove }: { records: PendingRecord[]; onRemove: (r: PendingRecord) => void }) {
    if (!records.length) return null;
    return (
        <div className="flex flex-wrap gap-1.5 px-3 pt-2">
            {records.map((r) => {
                const t = TYPE[r.entity_type];
                return (
                    <span key={`${r.entity_type}:${r.entity_id}`} className="inline-flex max-w-64 items-center gap-1.5 rounded-full border bg-secondary py-1 pl-2.5 pr-1 text-xs">
                        {r.entity_type === "WIKI_PAGE" ? <DocIcon icon={r.icon} className="size-3.5" /> : <t.icon className="size-3.5 text-muted-foreground" />}
                        <span className="truncate">{r.title}</span>
                        <span className="text-muted-foreground">{t.label}</span>
                        <button type="button" aria-label={`Remove ${r.title}`} onClick={() => onRemove(r)} className="flex size-5 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"><X className="size-3" /></button>
                    </span>
                );
            })}
        </div>
    );
}

/**
 * Pick a Docs page, checklist or form to share in the message (12 §24). Lists only what the person can read.
 * @perm tabs: Docs docs.pages.read (page access applies) · Checklists docs.pages.read · Forms docs.forms.read
 * @api GET /docs/pages?search= · GET /docs/checklists?search= · GET /docs/forms?search=
 */
export function ShareRecordDialog({ open, onOpenChange, initialType, selected, onPick }: {
    open: boolean;
    onOpenChange: (o: boolean) => void;
    initialType: ShareableRecordType;
    selected: PendingRecord[];
    onPick: (r: PendingRecord) => void;
}) {
    const canPages = usePermission("docs.pages.read");
    const canForms = usePermission("docs.forms.read");
    const [type, setType] = useState<ShareableRecordType>(initialType);
    const [search, setSearch] = useState("");
    const q = useDebouncedValue(search, 250);
    const params = { search: q || undefined, limit: 20 };
    const pages = usePages(params, open && type === "WIKI_PAGE" && canPages);
    const checklists = useChecklists(open && type === "WIKI_CHECKLIST" && canPages ? { ...params, archived: false } : { limit: 1 });
    const forms = useForms(open && type === "CUSTOM_FORM" && canForms ? params : { limit: 1 });
    const [lastInitial, setLastInitial] = useState(initialType);
    if (initialType !== lastInitial) { setLastInitial(initialType); setType(initialType); }

    const rows: PendingRecord[] =
        type === "WIKI_PAGE" ? (pages.data?.data ?? []).map((p) => ({ entity_type: "WIKI_PAGE", entity_id: p.id, title: p.title || "Untitled", icon: p.icon }))
            : type === "WIKI_CHECKLIST" ? (checklists.data?.data ?? []).map((c) => ({ entity_type: "WIKI_CHECKLIST", entity_id: c.id, title: c.name }))
                : (forms.data?.data ?? []).map((f) => ({ entity_type: "CUSTOM_FORM", entity_id: f.id, title: f.name }));
    const subtitle = (r: PendingRecord) => {
        if (r.entity_type === "WIKI_CHECKLIST") { const c = checklists.data?.data.find((x) => x.id === r.entity_id); return c ? checklistKindLabel(c) : ""; }
        if (r.entity_type === "CUSTOM_FORM") { const f = forms.data?.data.find((x) => x.id === r.entity_id); return f?.space?.name ?? ""; }
        const p = pages.data?.data.find((x) => x.id === r.entity_id); return p?.excerpt ?? "";
    };
    const loading = type === "WIKI_PAGE" ? pages.isFetching : type === "WIKI_CHECKLIST" ? checklists.isFetching : forms.isFetching;
    const isPicked = (r: PendingRecord) => selected.some((s) => s.entity_type === r.entity_type && s.entity_id === r.entity_id);
    const t = TYPE[type];

    return (
        <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) setSearch(""); }}>
            <DialogContent className="gap-3 p-0 sm:max-w-lg">
                <DialogHeader className="px-5 pt-5">
                    <DialogTitle>Share from Docs</DialogTitle>
                    <DialogDescription>People in the conversation open it with their own access.</DialogDescription>
                </DialogHeader>
                <Tabs value={type} onValueChange={(v) => setType(v as ShareableRecordType)} className="px-5">
                    <TabsList>
                        {canPages && <TabsTrigger value="WIKI_PAGE">Docs</TabsTrigger>}
                        {canPages && <TabsTrigger value="WIKI_CHECKLIST">Checklists</TabsTrigger>}
                        {canForms && <TabsTrigger value="CUSTOM_FORM">Forms</TabsTrigger>}
                    </TabsList>
                </Tabs>
                <Command shouldFilter={false} className="border-t bg-transparent">
                    <CommandInput value={search} onValueChange={setSearch} placeholder={`Search ${t.label.toLowerCase()}s…`} />
                    <CommandList className="max-h-80">
                        <CommandEmpty>{loading ? "Searching…" : search ? "Nothing matches" : `No ${t.label.toLowerCase()}s yet`}</CommandEmpty>
                        <CommandGroup>
                            {rows.map((r) => {
                                const picked = isPicked(r);
                                const sub = subtitle(r);
                                return (
                                    <CommandItem key={r.entity_id} value={r.entity_id} disabled={picked} onSelect={() => { onPick(r); onOpenChange(false); setSearch(""); }} className="gap-3 py-2">
                                        {r.entity_type === "WIKI_PAGE" ? <DocIcon icon={r.icon} /> : <t.icon className="size-4 text-muted-foreground" />}
                                        <div className="min-w-0 flex-1">
                                            <div className="truncate text-[13px]">{r.title}</div>
                                            {sub && <div className="truncate text-xs text-muted-foreground">{sub}</div>}
                                        </div>
                                        {picked && <span className="text-xs text-muted-foreground">Added</span>}
                                    </CommandItem>
                                );
                            })}
                        </CommandGroup>
                    </CommandList>
                </Command>
            </DialogContent>
        </Dialog>
    );
}
