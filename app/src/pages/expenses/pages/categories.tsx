import { useEffect, useState } from "react";
import { CurrencySelect } from "@/components/ui/currency-select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Archive, ArchiveRestore, Plus } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import { usePermissions } from "@/hooks/use-permission";
import { useTaxRates } from "@/features/billing/hooks/use-billing";
import {
    useArchivePaymentMethod, useCategories, useCategoryAction, useCreateCategory, useCreatePaymentMethod, useLedgerSettings, usePaymentMethods, useRestorePaymentMethod, useUpdateCategory, useUpdateLedgerSettings,
} from "@/features/expenses/hooks/use-expenses";
import type { LedgerCategory } from "@/features/expenses/interfaces/expenses.interfaces";
import { categoryFormSchema, paymentMethodFormSchema, type CategoryFormValues, type PaymentMethodFormValues } from "@/features/expenses/validation-schemas/expenses.schema";
import { LedgerPaymentMethodTypeOptions, PlLineOptions } from "@/config/constants/dropdowns/expenses/expenses.options";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { formatMoney } from "@/lib/format";
import { TrashRetentionCard } from "@/pages/trash/components/trash-retention-card";

const NONE = "__none";

/**
 * /expenses/categories — categories & subcategories, payment methods (bank accounts, cash), ledger settings, trash period.
 * @perm finance.categories.manage (edit categories and methods) · finance.ledger_settings.manage (settings) · finance.expenses_trash.manage (trash period; read-only otherwise) · read with finance.*.read
 * "Show archived" lists archived categories and payment methods with Restore (finance.categories.manage, same as Archive).
 * @api /ledger/categories (archived=true) · POST /ledger/categories/:id/archive|restore · /ledger/payment-methods (archived=true) · POST /ledger/payment-methods/:id/archive|restore · /ledger/settings · GET /trash/settings · PUT /trash/settings/INCOME_EXPENSE
 */
export default function CategoriesPage() {
    const p = usePermissions();
    const canManage = p.can("finance.categories.manage");
    const [showArchived, setShowArchived] = useState(false);
    const cats = useCategories(showArchived ? { archived: true } : undefined);
    const methods = usePaymentMethods(true, showArchived);
    const archive = useCategoryAction();
    const archiveMethod = useArchivePaymentMethod();
    const restoreMethod = useRestorePaymentMethod();
    const archivedSwitch = <label className="flex items-center gap-2 text-[13px] text-muted-foreground"><Switch checked={showArchived} onCheckedChange={setShowArchived} /> Show archived</label>;
    const rowProps = (c: LedgerCategory, kind: "INCOME" | "EXPENSE") => ({
        c, canManage,
        onEdit: () => { setEditing(c); setCatOpen(kind); },
        onArchiveToggle: () => archive.mutate({ id: c.id, action: c.archived_at ? "restore" : "archive" }),
    });
    const [editing, setEditing] = useState<LedgerCategory | null>(null);
    const [catOpen, setCatOpen] = useState<null | "INCOME" | "EXPENSE">(null);
    const [methodOpen, setMethodOpen] = useState(false);

    const tree = (kind: "INCOME" | "EXPENSE") => {
        const rows = (cats.data ?? []).filter((c) => c.kind === kind);
        const parents = rows.filter((c) => !c.parent_category_id);
        return (
            <div className="divide-y divide-border-soft rounded-lg border border-border bg-card">
                {parents.map((c) => (
                    <div key={c.id} className="px-4 py-2.5">
                        <CategoryRow {...rowProps(c, kind)} />
                        {rows.filter((s) => s.parent_category_id === c.id).map((s) => (
                            <div key={s.id} className="ml-5 border-l border-border pl-3"><CategoryRow {...rowProps(s, kind)} /></div>
                        ))}
                    </div>
                ))}
                {!parents.length && <EmptyState compact title="No categories" />}
            </div>
        );
    };

    return (
        <Page width="wide">
            <PageHeader title="Categories & settings" description="How income and expenses are classified, paid and reported." />
            <Tabs defaultValue="expense">
                <TabsList className="max-w-full overflow-x-auto">
                    <TabsTrigger value="expense">Expense categories</TabsTrigger>
                    <TabsTrigger value="income">Income categories</TabsTrigger>
                    <TabsTrigger value="methods">Payment methods</TabsTrigger>
                    {p.canAny("finance.ledger_settings.manage") && <TabsTrigger value="settings">Settings</TabsTrigger>}
                    <TabsTrigger value="trash">Trash</TabsTrigger>
                </TabsList>
                {(["expense", "income"] as const).map((k) => (
                    <TabsContent key={k} value={k} className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            {archivedSwitch}
                            {canManage && <Button onClick={() => { setEditing(null); setCatOpen(k === "income" ? "INCOME" : "EXPENSE"); }}><Plus /> New category</Button>}
                        </div>
                        {cats.isPending ? <ListSkeleton /> : cats.error ? <ErrorState error={cats.error} onRetry={() => cats.refetch()} /> : tree(k === "income" ? "INCOME" : "EXPENSE")}
                    </TabsContent>
                ))}
                <TabsContent value="methods" className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        {archivedSwitch}
                        {canManage && <Button onClick={() => setMethodOpen(true)}><Plus /> New payment method</Button>}
                    </div>
                    {methods.isPending ? <ListSkeleton /> : methods.error ? <ErrorState error={methods.error} /> : (
                        <div className="divide-y divide-border-soft rounded-lg border border-border bg-card">
                            {methods.data?.map((m) => (
                                <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]">
                                    <div><div className="flex items-center gap-2 font-medium text-foreground"><span className={m.archived_at ? "text-muted-foreground" : undefined}>{m.name}</span>{m.is_default && <Badge variant="info">Default</Badge>}{m.archived_at && <Badge variant="warning">Archived</Badge>}</div><div className="text-xs text-muted-foreground">{getDropdownOptionLabel(LedgerPaymentMethodTypeOptions, m.type)}{m.iban_last4 ? ` · •••• ${m.iban_last4}` : ""}{m.track_balance ? ` · tracks balance from ${formatMoney(m.opening_balance ?? 0, m.currency ?? "EUR")}` : ""}</div></div>
                                    {canManage && (m.archived_at
                                        ? <Button size="sm" variant="ghost" onClick={() => restoreMethod.mutate(m.id)}><ArchiveRestore /> Restore</Button>
                                        : <Button size="sm" variant="ghost" onClick={() => archiveMethod.mutate(m.id)}><Archive /> Archive</Button>)}
                                </div>
                            ))}
                        </div>
                    )}
                </TabsContent>
                <TabsContent value="settings"><SettingsPanel /></TabsContent>
                <TabsContent value="trash" className="max-w-2xl"><TrashRetentionCard module="INCOME_EXPENSE" /></TabsContent>
            </Tabs>
            <CategoryDialog kind={catOpen} onClose={() => setCatOpen(null)} category={editing} parents={(cats.data ?? []).filter((c) => !c.parent_category_id && !c.archived_at && c.kind === catOpen)} />
            <PaymentMethodDialog open={methodOpen} onOpenChange={setMethodOpen} />
        </Page>
    );
}

function CategoryRow({ c, canManage, onEdit, onArchiveToggle }: { c: LedgerCategory; canManage: boolean; onEdit: () => void; onArchiveToggle: () => void }) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-2 py-1 text-[13px]">
            <div className="flex min-w-0 items-center gap-2">
                <span className={c.archived_at ? "truncate text-muted-foreground" : "truncate text-foreground"}>{c.name}</span>
                {c.archived_at && <Badge variant="warning">Archived</Badge>}
                {c.pl_line && <Badge>{getDropdownOptionLabel(PlLineOptions, c.pl_line)}</Badge>}
                {c.default_tax_rate && <Badge variant="neutral">{c.default_tax_rate.name}</Badge>}
                <span className="text-xs text-muted-foreground">{c._count?.records ?? 0} records</span>
            </div>
            {canManage && (c.archived_at
                ? <Button size="sm" variant="ghost" onClick={onArchiveToggle}><ArchiveRestore /> Restore</Button>
                : <div className="flex gap-1"><Button size="sm" variant="ghost" onClick={onEdit}>Edit</Button><Button size="sm" variant="ghost" onClick={onArchiveToggle}>Archive</Button></div>)}
        </div>
    );
}

function CategoryDialog({ kind, onClose, category, parents }: { kind: null | "INCOME" | "EXPENSE"; onClose: () => void; category: LedgerCategory | null; parents: LedgerCategory[] }) {
    const create = useCreateCategory();
    const update = useUpdateCategory();
    const rates = useTaxRates(undefined, !!kind).data;
    const form = useForm<CategoryFormValues>({ resolver: zodResolver(categoryFormSchema) });
    useEffect(() => {
        if (kind) form.reset({ kind, name: category?.name ?? "", parent_category_id: category?.parent_category_id ?? NONE, pl_line: category?.pl_line ?? NONE, default_tax_rate_id: category?.default_tax_rate_id ?? NONE, is_operating: category?.is_operating ?? true });
    }, [kind, category, form]);
    const pending = create.isPending || update.isPending;
    const submit = form.handleSubmit((v) => {
        const dto = { name: v.name, parent_category_id: v.parent_category_id && v.parent_category_id !== NONE ? v.parent_category_id : null, pl_line: v.pl_line && v.pl_line !== NONE ? v.pl_line : null, default_tax_rate_id: v.default_tax_rate_id && v.default_tax_rate_id !== NONE ? v.default_tax_rate_id : null, is_operating: v.is_operating };
        if (category) update.mutate({ id: category.id, ...dto }, { onSuccess: onClose });
        else create.mutate({ kind: v.kind, ...dto }, { onSuccess: onClose });
    });
    return (
        <Dialog open={!!kind} onOpenChange={(o) => !pending && !o && onClose()}>
            <DialogContent className="sm:max-w-md">
                <Form {...form}>
                    <form onSubmit={submit} className="space-y-4">
                        <DialogHeader><DialogTitle>{category ? "Edit category" : `New ${kind === "INCOME" ? "income" : "expense"} category`}</DialogTitle><DialogDescription>Subcategories inherit the P&L line of their parent.</DialogDescription></DialogHeader>
                        <FormField control={form.control} name="name" render={({ field }) => (<FormItem><FormLabel>Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={form.control} name="parent_category_id" render={({ field }) => (<FormItem><FormLabel>Parent</FormLabel><Select value={field.value ?? NONE} onValueChange={field.onChange}><FormControl><SelectTrigger aria-label="Parent"><SelectValue /></SelectTrigger></FormControl><SelectContent><SelectItem value={NONE}>Top level</SelectItem>{parents.filter((x) => x.id !== category?.id).map((x) => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}</SelectContent></Select></FormItem>)} />
                        <FormField control={form.control} name="pl_line" render={({ field }) => (<FormItem><FormLabel>P&L line</FormLabel><Select value={field.value ?? NONE} onValueChange={field.onChange}><FormControl><SelectTrigger aria-label="P&L line"><SelectValue /></SelectTrigger></FormControl><SelectContent><SelectItem value={NONE}>Inherit / other</SelectItem>{PlLineOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent></Select></FormItem>)} />
                        <FormField control={form.control} name="default_tax_rate_id" render={({ field }) => (<FormItem><FormLabel>Default VAT</FormLabel><Select value={field.value ?? NONE} onValueChange={field.onChange}><FormControl><SelectTrigger aria-label="Default VAT"><SelectValue /></SelectTrigger></FormControl><SelectContent><SelectItem value={NONE}>Organization default</SelectItem>{rates?.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent></Select></FormItem>)} />
                        <FormField control={form.control} name="is_operating" render={({ field }) => (<FormItem className="flex items-center justify-between rounded-md border border-border p-3"><FormLabel>Counts as operating expense</FormLabel><FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl></FormItem>)} />
                        <DialogFooter><Button type="button" variant="ghost" onClick={onClose} disabled={pending}>Cancel</Button><Button type="submit" loading={pending}>{category ? "Save" : "Create"}</Button></DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}

function PaymentMethodDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
    const create = useCreatePaymentMethod();
    const form = useForm<PaymentMethodFormValues>({ resolver: zodResolver(paymentMethodFormSchema), defaultValues: { name: "", type: "BANK_TRANSFER", track_balance: true, currency: "", opening_balance: "", opening_date: "" } });
    useEffect(() => { if (open) form.reset(); }, [open, form]);
    const submit = form.handleSubmit((v) => create.mutate({ name: v.name, type: v.type, track_balance: v.track_balance, currency: v.currency ? v.currency.toUpperCase() : null, opening_balance: v.opening_balance || null, opening_date: v.opening_date || null }, { onSuccess: () => onOpenChange(false) }));
    return (
        <Dialog open={open} onOpenChange={(o) => !create.isPending && onOpenChange(o)}>
            <DialogContent className="sm:max-w-md">
                <Form {...form}>
                    <form onSubmit={submit} className="space-y-4">
                        <DialogHeader><DialogTitle>New payment method</DialogTitle><DialogDescription>Bank accounts and cash boxes can track a running balance.</DialogDescription></DialogHeader>
                        <FormField control={form.control} name="name" render={({ field }) => (<FormItem><FormLabel>Name</FormLabel><FormControl><Input placeholder="Piraeus business account" {...field} /></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={form.control} name="type" render={({ field }) => (<FormItem><FormLabel>Type</FormLabel><Select value={field.value} onValueChange={field.onChange}><FormControl><SelectTrigger aria-label="Type"><SelectValue /></SelectTrigger></FormControl><SelectContent>{LedgerPaymentMethodTypeOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent></Select></FormItem>)} />
                        <FormField control={form.control} name="track_balance" render={({ field }) => (<FormItem className="flex items-center justify-between rounded-md border border-border p-3"><FormLabel>Track balance</FormLabel><FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl></FormItem>)} />
                        <div className="grid grid-cols-3 gap-3">
                            <FormField control={form.control} name="opening_balance" render={({ field }) => (<FormItem><FormLabel>Opening</FormLabel><FormControl><Input inputMode="decimal" {...field} /></FormControl><FormMessage /></FormItem>)} />
                            <FormField control={form.control} name="opening_date" render={({ field }) => (<FormItem><FormLabel>As of</FormLabel><FormControl><Input type="date" {...field} /></FormControl></FormItem>)} />
                            <FormField control={form.control} name="currency" render={({ field }) => (<FormItem><FormLabel>Currency</FormLabel><FormControl><CurrencySelect value={field.value} onChange={field.onChange} /></FormControl></FormItem>)} />
                        </div>
                        <DialogFooter><Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={create.isPending}>Cancel</Button><Button type="submit" loading={create.isPending}>Create</Button></DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}

function SettingsPanel() {
    const s = useLedgerSettings();
    const save = useUpdateLedgerSettings();
    const rates = useTaxRates().data;
    const [threshold, setThreshold] = useState("");
    const [editingThreshold, setEditingThreshold] = useState(false);
    const savedThreshold = s.data?.approval_threshold_amount ? String(Number(s.data.approval_threshold_amount)) : "";
    useEffect(() => { if (!editingThreshold) setThreshold(savedThreshold); }, [savedThreshold, editingThreshold]);
    const savedReminder = String(s.data?.upcoming_expense_reminder_days ?? 0);
    const [reminder, setReminder] = useState(savedReminder);
    useEffect(() => setReminder(savedReminder), [savedReminder]);
    // 0 to 90 days, saved on blur / Enter; anything else reverts.
    const commitReminder = () => {
        const n = reminder.trim() === "" ? 0 : Number(reminder);
        if (!Number.isInteger(n) || n < 0 || n > 90) { setReminder(savedReminder); return; }
        if (String(n) !== savedReminder) save.mutate({ upcoming_expense_reminder_days: n });
        else setReminder(savedReminder);
    };
    // Saved on blur / Enter (optimistic, no Save button); invalid input reverts.
    const commitThreshold = () => {
        setEditingThreshold(false);
        const next = threshold.trim();
        if (next === savedThreshold) return;
        if (next && !(Number(next) >= 0)) { setThreshold(savedThreshold); return; }
        save.mutate({ approval_threshold_amount: next || null });
    };
    if (s.isPending) return <ListSkeleton />;
    if (s.error || !s.data) return <ErrorState error={s.error} />;
    const d = s.data;
    const toggle = (key: keyof typeof d, label: string, help: string) => (
        <div className="flex items-center justify-between gap-3 py-3">
            <div><div className="text-[13px] text-foreground">{label}</div><div className="text-xs text-muted-foreground">{help}</div></div>
            <Switch checked={!!d[key]} onCheckedChange={(v) => save.mutate({ [key]: v })} aria-label={label} />
        </div>
    );
    return (
        <div className="space-y-4">
            <div className="grid gap-4 rounded-lg border border-border bg-card p-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                    <Label htmlFor="threshold">Approval threshold ({d.effective_reporting_currency})</Label>
                    <Input id="threshold" inputMode="decimal" placeholder="No approval" value={threshold} onFocus={() => setEditingThreshold(true)} onChange={(e) => setThreshold(e.target.value)} onBlur={commitThreshold}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } if (e.key === "Escape") { setThreshold(savedThreshold); setEditingThreshold(false); } }} />
                    <p className="text-xs text-muted-foreground">Manual records above this gross amount need a second member to approve them.</p>
                </div>
                <div className="space-y-1.5">
                    <Label>Fiscal year starts</Label>
                    <Select value={String(d.fiscal_year_start_month)} onValueChange={(v) => save.mutate({ fiscal_year_start_month: Number(v) })}>
                        <SelectTrigger aria-label="Fiscal year start"><SelectValue /></SelectTrigger>
                        <SelectContent>{Array.from({ length: 12 }, (_, i) => <SelectItem key={i + 1} value={String(i + 1)}>{new Date(Date.UTC(2026, i, 1)).toLocaleString(undefined, { month: "long", timeZone: "UTC" })}</SelectItem>)}</SelectContent>
                    </Select>
                </div>
                <div className="space-y-1.5">
                    <Label>Default VAT on expenses</Label>
                    <Select value={d.default_expense_tax_rate_id ?? NONE} onValueChange={(v) => save.mutate({ default_expense_tax_rate_id: v === NONE ? null : v })}>
                        <SelectTrigger aria-label="Default expense VAT"><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value={NONE}>None</SelectItem>{rates?.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent>
                    </Select>
                </div>
                <div className="space-y-1.5">
                    <Label>Default VAT on income</Label>
                    <Select value={d.default_income_tax_rate_id ?? NONE} onValueChange={(v) => save.mutate({ default_income_tax_rate_id: v === NONE ? null : v })}>
                        <SelectTrigger aria-label="Default income VAT"><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value={NONE}>None</SelectItem>{rates?.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent>
                    </Select>
                </div>
            </div>
            <div className="divide-y divide-border-soft rounded-lg border border-border bg-card px-4">
                {toggle("auto_sync_invoices", "Sync invoices from Billing", "Every finalized invoice creates and updates its income record.")}
                {toggle("auto_sync_subscriptions", "Sync subscription invoices", "Finalized subscription invoices create and update their income records automatically.")}
                {toggle("auto_sync_payments", "Sync payments from Billing", "Unallocated payments and processing fees are booked automatically.")}
                {toggle("auto_categorize_suppliers", "Use supplier defaults", "Expenses from known suppliers get their default category and VAT.")}
                {toggle("duplicate_detection_enabled", "Detect duplicates", "Flag expenses with the same supplier, amount and reference.")}
                {toggle("require_approval_for_imports", "Require approval for imported invoices", "Expenses created from an imported supplier invoice or receipt wait for approval, whatever the amount.")}
                {toggle("ai_enabled", "AI features", "Reading uploaded invoices and receipts, and nightly checks for unusual expenses and budget overruns. Uses your AI connection.")}
                {d.ai_enabled && toggle("ai_auto_categorize", "Categorize new expenses with AI", "Expenses saved without a category get one suggested every few minutes; it is applied when the AI is at least 60% sure.")}
            </div>
            <div className="divide-y divide-border-soft rounded-lg border border-border bg-card px-4">
                <div className="flex items-center justify-between gap-3 py-3">
                    <div><div className="text-[13px] text-foreground">Remind before expenses are due</div><div className="text-xs text-muted-foreground">Days before the due date of unpaid and recurring expenses. 0 turns the reminders off.</div></div>
                    <Input inputMode="numeric" className="w-20" value={reminder} aria-label="Reminder days before due date" onChange={(e) => setReminder(e.target.value.replace(/\D/g, ""))} onBlur={commitReminder}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } if (e.key === "Escape") setReminder(savedReminder); }} />
                </div>
                {toggle("overdue_check_enabled", "Overdue alerts", "Notify people when income or expense records they can see become overdue.")}
                {toggle("monthly_summary_enabled", "Monthly summary", "On the 1st, send last month's income, expenses, profit, VAT and open balances to people who can read the profit and loss report.")}
            </div>
        </div>
    );
}
