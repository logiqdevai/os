import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CountrySelect } from "@/components/ui/country-select";
import { getBrowserCountry } from "@/lib/locale-codes.utils";
import { useCreateOrganization, useSwitchOrganization } from "@/features/session/hooks/use-session";
import { useCreateOrganizationCopy, useMyOrganizations } from "@/features/admin/organizations/hooks/use-organizations";
import type { CopyCategoryKey } from "@/features/admin/organizations/interfaces/organizations.interfaces";
import { CopyCategoryOptions } from "@/config/constants/dropdowns/admin/organization-copy.options";
import { createOrganizationSchema, type CreateOrganizationFormValues } from "@/features/session/validation-schemas/session.schema";
import { OrganizationCopyProgress } from "./organization-copy-progress";
import { Routes } from "@/routes/routes";

/**
 * New organization (01 §11), optionally started from an existing one (01 §149): pick the source and the categories
 * to copy. A plain create opens the new organization at once; a copy shows its progress here and opens it when done.
 * @api POST /auth/organizations (copy_from) · GET /organizations (copy_categories, copy progress)
 * @perm any signed-in user creates; copying needs organizations.organization.copy + read access in the source
 */
export function CreateOrganizationDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
    const create = useCreateOrganization();
    const createCopy = useCreateOrganizationCopy();
    const switchOrg = useSwitchOrganization();
    const navigate = useNavigate();
    const organizations = useMyOrganizations({ enabled: open });
    const sources = (organizations.data ?? []).filter((o) => o.can_copy && o.copy_categories.length > 0);
    const [copyingInto, setCopyingInto] = useState<string | null>(null);
    const form = useForm<CreateOrganizationFormValues>({
        resolver: zodResolver(createOrganizationSchema),
        defaultValues: { name: "", country: getBrowserCountry() ?? "", copy: false, source_id: undefined, categories: [] },
    });
    const [country, copy, sourceId, categories] = useWatch({ control: form.control, name: ["country", "copy", "source_id", "categories"] });
    const source = sources.find((o) => o.id === sourceId);
    const target = copyingInto ? organizations.data?.find((o) => o.id === copyingInto) : undefined;

    const close = (next: boolean) => {
        onOpenChange(next);
        if (!next) {
            form.reset();
            setCopyingInto(null);
        }
    };

    const pickSource = (id: string) => {
        const allowed = sources.find((o) => o.id === id)?.copy_categories ?? [];
        form.setValue("source_id", id, { shouldValidate: form.formState.isSubmitted });
        form.setValue("categories", categories.filter((c) => allowed.includes(c as CopyCategoryKey)));
    };

    /** Ticking a category also ticks what it links to (§149: "offers to include it"); unticking leaves the others. */
    const toggle = (key: CopyCategoryKey, on: boolean) => {
        const allowed = source?.copy_categories ?? [];
        const suggested = on ? (CopyCategoryOptions.find((c) => c.id === key)?.suggests ?? []).filter((s) => allowed.includes(s)) : [];
        const next = on ? [...new Set([...categories, key, ...suggested])] : categories.filter((c) => c !== key);
        form.setValue("categories", next, { shouldValidate: form.formState.isSubmitted });
    };

    const submit = form.handleSubmit((values) => {
        if (values.copy && values.source_id) {
            createCopy.mutate(
                { name: values.name, country: values.country || undefined, copy_from: { organization_id: values.source_id, categories: values.categories } },
                { onSuccess: (session) => setCopyingInto(session.active_organization?.id ?? null) }
            );
            return;
        }
        // The new organization opens (no success toast); a failure is toasted once by the global MutationCache.
        create.mutate({ name: values.name, country: values.country || undefined }, {
            onSuccess: () => {
                close(false);
                navigate(Routes.home.root);
            },
        });
    });

    if (copyingInto) {
        const done = target?.copy?.status === "COMPLETED" || target?.copy?.status === "FAILED";
        return (
            <Dialog open={open} onOpenChange={close}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>{target ? target.display_name : "New organization"}</DialogTitle>
                        <DialogDescription>The organization is ready. Copying what you chose runs in the background.</DialogDescription>
                    </DialogHeader>
                    {target?.copy ? <OrganizationCopyProgress copy={target.copy} /> : <p className="text-sm text-muted-foreground">Starting the copy…</p>}
                    <DialogFooter>
                        <Button type="button" variant="ghost" onClick={() => close(false)}>Close</Button>
                        <Button type="button" disabled={!done} loading={switchOrg.isPending} onClick={() => switchOrg.mutate(copyingInto, { onSuccess: () => close(false) })}>
                            Open organization
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        );
    }

    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
                <form onSubmit={submit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle>New organization</DialogTitle>
                        <DialogDescription>You become its owner. Data is fully separate from your other organizations.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-1.5">
                        <Label htmlFor="org-name">Organization name</Label>
                        <Input id="org-name" autoFocus {...form.register("name")} placeholder="Acme Studio" />
                        {form.formState.errors.name && <p className="text-xs text-danger">{form.formState.errors.name.message}</p>}
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="org-country">Country</Label>
                        <CountrySelect id="org-country" value={country} onChange={(c) => form.setValue("country", c)} emptyLabel="Not set" />
                        <p className="text-xs text-muted-foreground">Used for your default tax rates. You can change it later.</p>
                    </div>

                    {sources.length > 0 && (
                        <div className="space-y-3 rounded-lg border border-border p-3">
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <Label htmlFor="org-copy">Copy from an existing organization</Label>
                                    <p className="text-xs text-muted-foreground">Start with the setup and data of one of your organizations.</p>
                                </div>
                                <Switch id="org-copy" checked={copy} onCheckedChange={(v) => form.setValue("copy", v)} />
                            </div>
                            {copy && (
                                <>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="org-source">Copy from</Label>
                                        <Select value={sourceId ?? ""} onValueChange={pickSource}>
                                            <SelectTrigger id="org-source"><SelectValue placeholder="Choose an organization" /></SelectTrigger>
                                            <SelectContent>{sources.map((o) => <SelectItem key={o.id} value={o.id}>{o.display_name}</SelectItem>)}</SelectContent>
                                        </Select>
                                        {form.formState.errors.source_id && <p className="text-xs text-danger">{form.formState.errors.source_id.message}</p>}
                                    </div>
                                    {source && (
                                        <fieldset className="space-y-2">
                                            <legend className="mb-1 text-sm font-medium text-foreground">What to copy</legend>
                                            {CopyCategoryOptions.filter((c) => source.copy_categories.includes(c.id)).map((c) => (
                                                <label key={c.id} className="flex cursor-pointer items-start gap-2.5 rounded-md px-1 py-1 hover:bg-muted/50">
                                                    <Checkbox className="mt-0.5" checked={categories.includes(c.id)} onCheckedChange={(v) => toggle(c.id, v === true)} />
                                                    <span className="min-w-0">
                                                        <span className="block text-sm text-foreground">{c.label}</span>
                                                        <span className="block text-xs text-muted-foreground">{c.description}</span>
                                                    </span>
                                                </label>
                                            ))}
                                            {form.formState.errors.categories && <p className="text-xs text-danger">{form.formState.errors.categories.message}</p>}
                                            <p className="pt-1 text-xs text-muted-foreground">Never copied: invoices, payments, expenses, time entries, messages, tickets, files, audit history, integrations and API keys.</p>
                                        </fieldset>
                                    )}
                                </>
                            )}
                        </div>
                    )}

                    <DialogFooter>
                        <Button type="button" variant="ghost" onClick={() => close(false)}>Cancel</Button>
                        <Button type="submit" loading={create.isPending || createCopy.isPending}>{copy ? "Create and copy" : "Create"}</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
